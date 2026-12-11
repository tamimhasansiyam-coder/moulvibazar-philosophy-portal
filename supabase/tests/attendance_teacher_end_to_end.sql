-- End-to-end role simulation using synthetic identities in disposable Supabase only.
-- Exercises the same authenticated RPC/RLS path used by the frontend.
BEGIN;

-- Stable synthetic identities and isolated academic catalog.
-- Academic session must exist before synthetic student Auth users are created:
-- migration 035 validates student session/year in the trusted Auth trigger.
-- Seed the catalog as the disposable database owner, bypassing the production-facing
-- Department Admin trigger only for this synthetic fixture. Restore triggers before
-- creating Auth users or exercising any authenticated attendance path.
SET LOCAL session_replication_role = replica;
INSERT INTO public.academic_sessions (id, session_name, is_active, available_years)
VALUES ('00000000-0000-4000-8000-000000000385','2099-2099-CI-ATTENDANCE',TRUE,ARRAY[1,2,3,4]::SMALLINT[])
ON CONFLICT (id) DO UPDATE SET is_active = TRUE, available_years = ARRAY[1,2,3,4]::SMALLINT[];
SET LOCAL session_replication_role = origin;

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES
  ('00000000-0000-4000-8000-000000000381','authenticated','authenticated','ci-attendance-teacher@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"account_type":"teacher","full_name":"CI Attendance Teacher","phone":"+8801000000381","designation":"CI Test Teacher","academic_qualification":"CI Test Qualification"}'::jsonb,now(),now()),
  ('00000000-0000-4000-8000-000000000382','authenticated','authenticated','ci-attendance-head@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"account_type":"teacher","full_name":"CI Department Head","phone":"+8801000000382","designation":"CI Test Head","academic_qualification":"CI Test Qualification"}'::jsonb,now(),now()),
  ('00000000-0000-4000-8000-000000000383','authenticated','authenticated','ci-attendance-student@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"account_type":"student","full_name":"CI Synthetic Student","roll_number":"CI-ROLL-383","reg_number":"CI-REG-383","session":"2099-2099-CI-ATTENDANCE","batch":"CI-TEST-BATCH","semester":"১ম বর্ষ","phone":"+8801000000383","guardian_phone":"+8801000000385"}'::jsonb,now(),now()),
  ('00000000-0000-4000-8000-000000000384','authenticated','authenticated','ci-attendance-wrong-cohort@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"account_type":"student","full_name":"CI Wrong Cohort Student","roll_number":"CI-ROLL-384","reg_number":"CI-REG-384","session":"2099-2099-CI-ATTENDANCE","batch":"CI-TEST-BATCH","semester":"২য় বর্ষ","phone":"+8801000000384","guardian_phone":"+8801000000386"}'::jsonb,now(),now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, full_name, email, role, status, session, semester, roll_number, reg_number)
VALUES
  ('00000000-0000-4000-8000-000000000381','CI Attendance Teacher','ci-attendance-teacher@example.invalid','teacher','active',NULL,NULL,NULL,NULL),
  ('00000000-0000-4000-8000-000000000382','CI Department Head','ci-attendance-head@example.invalid','department_admin','active',NULL,NULL,NULL,NULL),
  ('00000000-0000-4000-8000-000000000383','CI Synthetic Student','ci-attendance-student@example.invalid','student','active','2099-2099-CI-ATTENDANCE','১ম বর্ষ','CI-ROLL-383','CI-REG-383'),
  ('00000000-0000-4000-8000-000000000384','CI Wrong Cohort Student','ci-attendance-wrong-cohort@example.invalid','student','active','2098-2099-CI-OTHER','১ম বর্ষ','CI-ROLL-384','CI-REG-384')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name, email = EXCLUDED.email, role = EXCLUDED.role,
  status = EXCLUDED.status, session = EXCLUDED.session, semester = EXCLUDED.semester,
  roll_number = EXCLUDED.roll_number, reg_number = EXCLUDED.reg_number;

-- Seed synthetic course fixtures as the disposable database owner only.
SET LOCAL session_replication_role = replica;
INSERT INTO public.courses (id, code, title, semester, is_active)
VALUES ('00000000-0000-4000-8000-000000000386','CI-ATTENDANCE-038','CI Attendance Test Course',NULL,TRUE)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, is_active = TRUE;
INSERT INTO public.course_offerings (id, course_id, academic_session_id, year, is_active)
VALUES ('00000000-0000-4000-8000-000000000387','00000000-0000-4000-8000-000000000386','00000000-0000-4000-8000-000000000385',1,TRUE)
ON CONFLICT (id) DO UPDATE SET is_active = TRUE;
SET LOCAL session_replication_role = origin;

-- Authenticate as a teacher who has no assigned-course relationship.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000381',TRUE);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000381","role":"authenticated"}',TRUE);
SET LOCAL ROLE authenticated;

DO $teacher_e2e$
DECLARE
  saved_id UUID;
  found_count INTEGER;
  blocked BOOLEAN;
  affected INTEGER;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.get_attendance_student_roster(500,0)
    WHERE id = '00000000-0000-4000-8000-000000000383'
  ) THEN
    RAISE EXCEPTION 'Teacher could not load the synthetic active student roster.';
  END IF;

  saved_id := public.save_attendance_session(
    NULL, DATE '2099-01-05',
    '00000000-0000-4000-8000-000000000386',
    'CI Attendance Test Course', '১ম বর্ষ', '09:00',
    '[{"student_id":"00000000-0000-4000-8000-000000000383","status":"present","note":"CI teacher submission"}]'::jsonb,
    '00000000-0000-4000-8000-000000000387'
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.attendance_sessions
    WHERE id = saved_id AND creator_id = auth.uid()
      AND course_offering_id = '00000000-0000-4000-8000-000000000387'
  ) THEN
    RAISE EXCEPTION 'Teacher submission did not create a correctly attributed session.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.attendance_records
    WHERE session_id = saved_id
      AND student_id = '00000000-0000-4000-8000-000000000383'
      AND recorded_by = auth.uid() AND status = 'present'
  ) THEN
    RAISE EXCEPTION 'Teacher submission did not persist the attendance record.';
  END IF;

  SELECT count(*) INTO found_count
  FROM public.attendance_audit_events
  WHERE session_id = saved_id;
  IF found_count <> 0 THEN
    RAISE EXCEPTION 'Teacher must not read the restricted attendance audit log.';
  END IF;

  blocked := FALSE;
  BEGIN
    PERFORM public.save_attendance_session(
      saved_id, DATE '2099-01-05',
      '00000000-0000-4000-8000-000000000386',
      'CI Attendance Test Course', '১ম বর্ষ', '09:00',
      '[{"student_id":"00000000-0000-4000-8000-000000000383","status":"late"}]'::jsonb,
      '00000000-0000-4000-8000-000000000387'
    );
  EXCEPTION WHEN OTHERS THEN
    blocked := position('Teachers may submit new attendance only' IN SQLERRM) > 0;
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Teacher historical attendance update through RPC was not explicitly denied.';
  END IF;

  blocked := FALSE;
  BEGIN
    PERFORM public.save_attendance_session(
      NULL, DATE '2099-01-06',
      '00000000-0000-4000-8000-000000000386',
      'CI Attendance Test Course', '১ম বর্ষ', '09:00',
      '[{"student_id":"00000000-0000-4000-8000-000000000384","status":"present"}]'::jsonb,
      '00000000-0000-4000-8000-000000000387'
    );
  EXCEPTION WHEN OTHERS THEN
    blocked := position('wrong-cohort student' IN SQLERRM) > 0;
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Teacher submission for a student outside the offering cohort was not denied.';
  END IF;

  blocked := FALSE;
  BEGIN
    PERFORM public.save_attendance_session(
      NULL, DATE '2099-01-07',
      '00000000-0000-4000-8000-000000000386',
      'CI Attendance Test Course', '১ম বর্ষ', '09:00',
      '[{"student_id":"00000000-0000-4000-8000-000000000383","status":"present"},{"student_id":"00000000-0000-4000-8000-000000000383","status":"absent"}]'::jsonb,
      '00000000-0000-4000-8000-000000000387'
    );
  EXCEPTION WHEN OTHERS THEN
    blocked := position('unique student records' IN SQLERRM) > 0;
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Duplicate student attendance rows were not rejected.';
  END IF;

  UPDATE public.attendance_sessions
  SET start_time = '10:00'
  WHERE id = saved_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'Teacher directly updated a historical attendance session.';
  END IF;

  UPDATE public.attendance_records
  SET status = 'absent'
  WHERE session_id = saved_id
    AND student_id = '00000000-0000-4000-8000-000000000383';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'Teacher directly updated a historical attendance record.';
  END IF;

  DELETE FROM public.attendance_records
  WHERE session_id = saved_id
    AND student_id = '00000000-0000-4000-8000-000000000383';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'Teacher directly deleted a historical attendance record.';
  END IF;

  DELETE FROM public.attendance_sessions WHERE id = saved_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'Teacher directly deleted a historical attendance session.';
  END IF;
END;
$teacher_e2e$;

RESET ROLE;

-- The Department Head can correct the teacher's historical session and inspect
-- the resulting immutable before/after audit trail.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000382',TRUE);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000382","role":"authenticated"}',TRUE);
SET LOCAL ROLE authenticated;

DO $admin_e2e$
DECLARE
  saved_id UUID;
  audit_count INTEGER;
  updated_status TEXT;
BEGIN
  SELECT id INTO saved_id
  FROM public.attendance_sessions
  WHERE creator_id = '00000000-0000-4000-8000-000000000381'
    AND course_offering_id = '00000000-0000-4000-8000-000000000387'
    AND class_date = DATE '2099-01-05';

  IF saved_id IS NULL THEN
    RAISE EXCEPTION 'Department Head could not locate the teacher-created session.';
  END IF;

  PERFORM public.save_attendance_session(
    saved_id, DATE '2099-01-05',
    '00000000-0000-4000-8000-000000000386',
    'CI Attendance Test Course', '১ম বর্ষ', '09:30',
    '[{"student_id":"00000000-0000-4000-8000-000000000383","status":"late","note":"CI admin correction"}]'::jsonb,
    '00000000-0000-4000-8000-000000000387'
  );

  SELECT record.status INTO updated_status
  FROM public.attendance_records AS record
  WHERE record.session_id = saved_id
    AND record.student_id = '00000000-0000-4000-8000-000000000383';
  IF updated_status IS DISTINCT FROM 'late' THEN
    RAISE EXCEPTION 'Department Head could not correct historical attendance.';
  END IF;

  SELECT count(*) INTO audit_count
  FROM public.attendance_audit_events
  WHERE session_id = saved_id
    AND actor_id = auth.uid()
    AND actor_role = 'department_admin'
    AND action IN ('UPDATE','DELETE','INSERT')
    AND (before_data IS NOT NULL OR after_data IS NOT NULL);

  IF audit_count < 3 THEN
    RAISE EXCEPTION 'Expected session and record before/after audit events; found %.', audit_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.attendance_audit_events
    WHERE session_id = saved_id
      AND actor_id = auth.uid()
      AND resource_type = 'attendance_record'
      AND action = 'DELETE'
      AND before_data->>'status' = 'present'
      AND after_data IS NULL
  ) OR NOT EXISTS (
    SELECT 1 FROM public.attendance_audit_events
    WHERE session_id = saved_id
      AND actor_id = auth.uid()
      AND resource_type = 'attendance_record'
      AND action = 'INSERT'
      AND before_data IS NULL
      AND after_data->>'status' = 'late'
  ) THEN
    RAISE EXCEPTION 'Attendance before/after snapshots were not captured correctly.';
  END IF;
END;
$admin_e2e$;

RESET ROLE;
ROLLBACK;
