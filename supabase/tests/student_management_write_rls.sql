-- Transactional tests for migration 031.
-- Run only after migrations 030 through 032 in a staging/test database.
-- All data changes are rolled back at the end.

BEGIN;

-- Every active teacher can view all non-pending students, including contact and
-- attendance fields, regardless of the teacher's currently assigned course.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::text FROM public.profiles
   WHERE role = 'teacher' AND status = 'active'
   ORDER BY created_at LIMIT 1),
  true
);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE
  visible_total BIGINT;
  expected_total BIGINT;
BEGIN
  SELECT COALESCE(MAX(total_count), 0) INTO visible_total
  FROM public.get_student_management_page(NULL, NULL, NULL, 500, 0);
  SELECT COUNT(*) INTO expected_total
  FROM public.profiles
  WHERE role = 'student' AND status IS DISTINCT FROM 'pending';

  IF visible_total <> expected_total THEN
    RAISE EXCEPTION 'Teacher directory must include every non-pending student: expected %, got %.',
      expected_total, visible_total;
  END IF;

  -- Student-directory rows include the attendance aggregates; dedicated
  -- attendance administration/report RPCs remain restricted to administrators.
END;
$test$;

SELECT count(*) AS teacher_student_rows
FROM public.get_student_management_page(NULL, NULL, NULL, 50, 0);

-- Teacher may change a student's account status, but may not change private
-- or institution-controlled fields outside the allowed editor.
DO $test$
DECLARE
  student_row RECORD;
  target_student UUID;
  affected_rows INTEGER := 0;
BEGIN
  SELECT page.* INTO student_row
  FROM public.get_student_management_page(NULL, NULL, NULL, 500, 0) AS page
  WHERE EXISTS (
    SELECT 1
    FROM public.class_routines AS assigned_routine
    JOIN public.teachers AS assigned_teacher
      ON assigned_teacher.id = assigned_routine.teacher_id
     AND assigned_teacher.profile_id = auth.uid()
     AND assigned_teacher.is_active = TRUE
    JOIN public.course_offerings AS assigned_offering
      ON assigned_offering.id = assigned_routine.course_offering_id
    JOIN public.academic_sessions AS assigned_session
      ON assigned_session.id = assigned_offering.academic_session_id
    WHERE assigned_session.session_name = page.session
      AND CASE assigned_offering.year
        WHEN 1 THEN '১ম বর্ষ'
        WHEN 2 THEN '২য় বর্ষ'
        WHEN 3 THEN '৩য় বর্ষ'
        WHEN 4 THEN '৪র্থ বর্ষ'
        ELSE NULL
      END = page.semester
  )
  ORDER BY page.created_at DESC
  LIMIT 1;
  target_student := student_row.id;

  IF target_student IS NOT NULL THEN
    IF student_row.email IS NULL
       OR student_row.phone IS NULL
       OR student_row.guardian_phone IS NULL THEN
      RAISE EXCEPTION 'Teacher student-management RPC did not return student email, student phone, and guardian phone.';
    END IF;

    PERFORM public.update_student_profile(
      target_student,
      student_row.full_name,
      COALESCE(student_row.roll_number, ''),
      COALESCE(student_row.reg_number, ''),
      COALESCE(student_row.session, ''),
      COALESCE(student_row.batch, ''),
      COALESCE(student_row.semester, ''),
      COALESCE(student_row.phone, ''),
      COALESCE(student_row.guardian_phone, ''),
      'inactive'
    );
    PERFORM public.update_student_profile(
      target_student,
      student_row.full_name,
      COALESCE(student_row.roll_number, ''),
      COALESCE(student_row.reg_number, ''),
      COALESCE(student_row.session, ''),
      COALESCE(student_row.batch, ''),
      COALESCE(student_row.semester, ''),
      COALESCE(student_row.phone, ''),
      COALESCE(student_row.guardian_phone, ''),
      'active'
    );

    BEGIN
      UPDATE public.profiles
      SET address = COALESCE(address, '') || ' test'
      WHERE id = target_student;
      GET DIAGNOSTICS affected_rows = ROW_COUNT;
    EXCEPTION WHEN OTHERS THEN
      affected_rows := 0;
    END;

    IF affected_rows > 0 THEN
      RAISE EXCEPTION 'Teacher direct profile update unexpectedly succeeded.';
    END IF;
  ELSE
    RAISE NOTICE 'No active student fixture found; teacher write checks skipped.';
  END IF;
END;
$test$;
RESET ROLE;

DO $test$
DECLARE
  teacher_id UUID := NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
  audit_count INTEGER;
BEGIN
  SELECT count(*) INTO audit_count
  FROM public.audit_logs
  WHERE actor_id = teacher_id
    AND action = 'student_profile_updated'
    AND resource_type = 'student_profile'
    AND created_at >= transaction_timestamp();

  IF audit_count < 2 THEN
    RAISE EXCEPTION 'Teacher student changes were not recorded in audit_logs.';
  END IF;
END;
$test$;

-- Only the roles that can open the Attendance Manager may use its limited
-- student roster and session summary RPCs.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::text FROM public.profiles
   WHERE role = 'department_admin' AND status = 'active'
   ORDER BY created_at LIMIT 1),
  true
);
SET LOCAL ROLE authenticated;
SELECT count(*) AS admin_attendance_roster_rows
FROM public.get_attendance_student_roster(500, 0);
SELECT count(*) AS admin_attendance_summary_rows
FROM public.get_attendance_session_summaries(
  (SELECT COALESCE(array_agg(id), ARRAY[]::UUID[]) FROM public.attendance_sessions)
);
RESET ROLE;

-- A student must not enumerate the student-management RPC or alter academic
-- identity fields on their own profile.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::text FROM public.profiles
   WHERE role = 'student' AND status = 'active'
   ORDER BY created_at LIMIT 1),
  true
);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE
  blocked BOOLEAN := false;
  error_message TEXT;
BEGIN
  BEGIN
    PERFORM 1 FROM public.get_student_management_page(NULL, NULL, NULL, 50, 0);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'You are not authorized to view student management data.%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Student-management RPC unexpectedly allowed a student account.';
  END IF;

  blocked := false;
  BEGIN
    UPDATE public.profiles
    SET roll_number = COALESCE(roll_number, '') || '_test'
    WHERE id = auth.uid();
    IF NOT FOUND THEN
      blocked := true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    blocked := true;
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Student self-edit unexpectedly changed an institution-managed roll number.';
  END IF;

  blocked := false;
  BEGIN
    PERFORM public.update_student_profile(
      auth.uid(), 'Changed by student', '', '', '', '', '', '', '', 'inactive'
    );
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'You are not authorized to update student records.%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Student account unexpectedly executed the staff update RPC.';
  END IF;
END;
$test$;
RESET ROLE;

-- A signed-in identity with no active profile must fail closed in every new
-- SECURITY DEFINER RPC, rather than passing a NULL NOT IN check.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE
  blocked BOOLEAN;
  error_message TEXT;
BEGIN
  blocked := false;
  BEGIN
    PERFORM 1 FROM public.get_student_management_page(NULL, NULL, NULL, 1, 0);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'You are not authorized to view student management data.%';
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Inactive identity passed student-management RPC authorization.'; END IF;

  blocked := false;
  BEGIN
    PERFORM 1 FROM public.get_attendance_report(NULL, NULL, NULL, NULL, 1, 0);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'You are not authorized to view attendance reports.%';
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Inactive identity passed attendance-report RPC authorization.'; END IF;

  blocked := false;
  BEGIN
    PERFORM 1 FROM public.get_attendance_dashboard_summary();
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'You are not authorized to view the attendance dashboard.%';
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Inactive identity passed attendance-dashboard RPC authorization.'; END IF;

  blocked := false;
  BEGIN
    PERFORM 1 FROM public.get_attendance_session_summaries(ARRAY[]::UUID[]);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'You are not authorized to view attendance session summaries.%';
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Inactive identity passed attendance-session RPC authorization.'; END IF;

  blocked := false;
  BEGIN
    PERFORM 1 FROM public.get_attendance_student_roster(50, 0);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'You are not authorized to view the attendance student roster.%';
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Inactive identity passed attendance-roster RPC authorization.'; END IF;
END;
$test$;
RESET ROLE;

ROLLBACK;
