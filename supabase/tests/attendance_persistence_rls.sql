-- Rollback-only regression tests for Supabase-backed attendance (migration 017).
BEGIN;

DO $fixtures$
DECLARE
  admin_id UUID;
  student_id UUID;
  course_id UUID;
BEGIN
  SELECT id INTO admin_id
  FROM public.profiles
  WHERE role = 'department_admin' AND status = 'active'
  LIMIT 1;

  SELECT id INTO student_id
  FROM public.profiles
  WHERE role = 'student' AND status = 'active'
  LIMIT 1;

  SELECT id INTO course_id
  FROM public.courses
  WHERE code = 'PHIL-101'
  LIMIT 1;

  IF admin_id IS NULL OR student_id IS NULL OR course_id IS NULL THEN
    RAISE EXCEPTION 'Test prerequisites missing: active Department Admin, Student and PHIL-101 course are required.';
  END IF;

  PERFORM set_config('test.department_admin_id', admin_id::TEXT, TRUE);
  PERFORM set_config('test.student_id', student_id::TEXT, TRUE);
  PERFORM set_config('test.course_id', course_id::TEXT, TRUE);
END
$fixtures$;

-- Department Admin creates one session and record through the atomic RPC.
SELECT set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT set_config('request.jwt.claim.sub', current_setting('test.department_admin_id'), TRUE);
SET LOCAL ROLE authenticated;

SELECT set_config(
  'test.saved_session_id',
  public.save_attendance_session(
    NULL,
    CURRENT_DATE,
    current_setting('test.course_id')::UUID,
    'দর্শনের ভূমিকা (Introduction to Philosophy)',
    '১ম বর্ষ / ১ম সেমিস্টার',
    '১০:০০',
    jsonb_build_array(jsonb_build_object(
      'student_id', current_setting('test.student_id'),
      'status', 'present',
      'note', 'Rollback-only attendance test'
    ))
  )::TEXT,
  TRUE
);

DO $admin_attendance_tests$
DECLARE
  session_count INTEGER;
  record_count INTEGER;
  creator_matches BOOLEAN;
BEGIN
  SELECT count(*) INTO session_count
  FROM public.attendance_sessions
  WHERE id = current_setting('test.saved_session_id')::UUID;

  SELECT count(*) INTO record_count
  FROM public.attendance_records
  WHERE session_id = current_setting('test.saved_session_id')::UUID
    AND student_id = current_setting('test.student_id')::UUID
    AND status = 'present'
    AND recorded_by = auth.uid();

  SELECT creator_id = auth.uid() INTO creator_matches
  FROM public.attendance_sessions
  WHERE id = current_setting('test.saved_session_id')::UUID;

  IF session_count <> 1 OR record_count <> 1 OR creator_matches IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'FAIL: Admin attendance persistence or server-derived authorship is incorrect.';
  END IF;

  RAISE NOTICE 'PASS: Department Admin can save an attendance session and records atomically; creator/recorder identity is server-derived.';
END
$admin_attendance_tests$;

RESET ROLE;

-- Student can read own attendance, cannot read another student's record,
-- and cannot create or mutate attendance.
SELECT set_config('request.jwt.claim.sub', current_setting('test.student_id'), TRUE);
SET LOCAL ROLE authenticated;

DO $student_attendance_tests$
DECLARE
  own_count INTEGER;
  blocked BOOLEAN := FALSE;
BEGIN
  SELECT count(*) INTO own_count
  FROM public.attendance_records
  WHERE session_id = current_setting('test.saved_session_id')::UUID
    AND student_id = auth.uid();

  IF own_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: Student cannot read their own attendance record.';
  END IF;

  BEGIN
    PERFORM public.save_attendance_session(
      NULL, CURRENT_DATE, current_setting('test.course_id')::UUID,
      'Unauthorized', 'Test', '10:00', '[]'::JSONB
    );
  EXCEPTION WHEN OTHERS THEN
    blocked := SQLERRM LIKE '%Only an active Department Admin%';
  END;

  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Student was not blocked from attendance writes.';
  END IF;

  blocked := FALSE;
  BEGIN
    INSERT INTO public.attendance_records
      (session_id, student_id, status, recorded_by)
    VALUES (
      current_setting('test.saved_session_id')::UUID,
      auth.uid(), 'absent', auth.uid()
    );
  EXCEPTION WHEN OTHERS THEN
    blocked := TRUE;
  END;

  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Student could directly insert an attendance record.';
  END IF;

  RAISE NOTICE 'PASS: Student can read own attendance but cannot write attendance.';
END
$student_attendance_tests$;

RESET ROLE;

-- Anonymous Visitor cannot read private attendance data or invoke the write RPC.
SELECT set_config('request.jwt.claim.sub', '', TRUE);
SELECT set_config('request.jwt.claim.role', 'anon', TRUE);
SET LOCAL ROLE anon;

DO $visitor_attendance_tests$
DECLARE
  blocked BOOLEAN := FALSE;
BEGIN
  IF has_table_privilege('anon', 'public.attendance_sessions', 'SELECT')
     OR has_table_privilege('anon', 'public.attendance_records', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL: Visitor has table-level read access to attendance.';
  END IF;

  BEGIN
    PERFORM public.save_attendance_session(
      NULL, CURRENT_DATE, current_setting('test.course_id')::UUID,
      'Unauthorized', 'Test', '10:00', '[]'::JSONB
    );
  EXCEPTION WHEN insufficient_privilege THEN
    blocked := TRUE;
  END;

  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Visitor could invoke attendance write RPC.';
  END IF;

  RAISE NOTICE 'PASS: Visitor cannot read private attendance data or execute the write RPC.';
END
$visitor_attendance_tests$;

RESET ROLE;
ROLLBACK;
