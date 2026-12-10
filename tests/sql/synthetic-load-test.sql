-- Synthetic load regression test: 700 students x 30 classes = 21,000 attendance rows.
-- Disposable local Supabase only. Entire transaction is rolled back.
BEGIN;

DO $load_test$
DECLARE
  developer_id UUID;
  load_session_id UUID;
  load_course_id UUID;
  student_rows BIGINT;
  total_rows BIGINT;
  session_rows BIGINT;
  max_total BIGINT;
  started_at TIMESTAMPTZ;
  elapsed_ms NUMERIC;
  iteration INTEGER;
BEGIN
  SELECT completed_user_id INTO developer_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE AND completed_at IS NOT NULL;

  IF developer_id IS NULL THEN
    RAISE EXCEPTION 'CI Developer bootstrap identity is missing.';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', developer_id::text, TRUE);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);

  INSERT INTO public.academic_sessions (session_name, available_years, is_active)
  VALUES ('LOAD-TEST-2026', ARRAY[1]::SMALLINT[], TRUE)
  RETURNING id INTO load_session_id;

  INSERT INTO public.courses (code, title, semester, credits)
  VALUES ('LOAD-PHI-001', 'Synthetic Load Test Course', '১ম বর্ষ', 3.0)
  RETURNING id INTO load_course_id;

  -- Auth trigger creates each linked pending student profile.
  INSERT INTO auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  SELECT
    gen_random_uuid(),
    'authenticated',
    'authenticated',
    'load-' || lpad(g::text, 4, '0') || '@local.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'full_name', 'Load Student ' || lpad(g::text, 4, '0'),
      'account_type', 'student',
      'roll_number', 'LOAD-' || lpad(g::text, 4, '0'),
      'reg_number', 'LOAD-REG-' || lpad(g::text, 4, '0'),
      'session', 'LOAD-TEST-2026',
      'batch', 'LOAD-TEST',
      'semester', '১ম বর্ষ',
      'phone', '+8801900' || lpad(g::text, 6, '0'),
      'guardian_phone', '+8801800' || lpad(g::text, 6, '0')
    ),
    now(),
    now()
  FROM generate_series(1, 700) AS g;

  UPDATE public.profiles
  SET status = 'active'
  WHERE email LIKE 'load-%@local.test'
    AND role = 'student';

  GET DIAGNOSTICS student_rows = ROW_COUNT;
  IF student_rows <> 700 THEN
    RAISE EXCEPTION 'Expected 700 synthetic student profiles; created %.', student_rows;
  END IF;

  INSERT INTO public.attendance_sessions (
    class_date, course_id, course_title, semester, start_time,
    creator_id, late_credit_rule
  )
  SELECT
    DATE '2026-01-01' + g,
    load_course_id,
    'Synthetic Load Test Course',
    '১ম বর্ষ',
    '10:00',
    developer_id,
    0.50
  FROM generate_series(1, 30) AS g;

  INSERT INTO public.attendance_records (
    session_id, student_id, status, recorded_by
  )
  SELECT
    attendance_session.id,
    student.id,
    CASE (substring(student.roll_number FROM '[0-9]+
      WHEN 0 THEN 'late'
      WHEN 1 THEN 'absent'
      ELSE 'present'
    END,
    developer_id
  FROM public.attendance_sessions attendance_session
  CROSS JOIN public.profiles student
  WHERE attendance_session.course_id = load_course_id
    AND attendance_session.course_title = 'Synthetic Load Test Course'
    AND student.email LIKE 'load-%@local.test';

  SELECT count(*) INTO total_rows
  FROM public.attendance_records record
  JOIN public.attendance_sessions attendance_session ON attendance_session.id = record.session_id
  WHERE attendance_session.course_id = load_course_id;

  IF total_rows <> 21000 THEN
    RAISE EXCEPTION 'Expected 21,000 synthetic attendance records; found %.', total_rows;
  END IF;

  -- Verify the first and second pages of the server-side student list.
  FOR iteration IN 1..3 LOOP
    started_at := clock_timestamp();
    SELECT count(*), max(total_count)
      INTO student_rows, max_total
    FROM public.get_student_management_page('Load Student', 'LOAD-TEST-2026', '১ম বর্ষ', 500, 0);
    elapsed_ms := EXTRACT(EPOCH FROM clock_timestamp() - started_at) * 1000;
    IF student_rows <> 500 OR max_total <> 700 THEN
      RAISE EXCEPTION 'Student page 1 mismatch: rows %, total %.', student_rows, max_total;
    END IF;
    IF elapsed_ms > 15000 THEN
      RAISE EXCEPTION 'Student page 1 exceeded 15s budget: % ms.', elapsed_ms;
    END IF;
    RAISE NOTICE 'LOAD_TEST student_page_1 iteration=% rows=% total=% elapsed_ms=%',
      iteration, student_rows, max_total, round(elapsed_ms, 2);

    started_at := clock_timestamp();
    SELECT count(*), max(total_count)
      INTO student_rows, max_total
    FROM public.get_student_management_page('Load Student', 'LOAD-TEST-2026', '১ম বর্ষ', 500, 500);
    elapsed_ms := EXTRACT(EPOCH FROM clock_timestamp() - started_at) * 1000;
    IF student_rows <> 200 OR max_total <> 700 THEN
      RAISE EXCEPTION 'Student page 2 mismatch: rows %, total %.', student_rows, max_total;
    END IF;
    IF elapsed_ms > 15000 THEN
      RAISE EXCEPTION 'Student page 2 exceeded 15s budget: % ms.', elapsed_ms;
    END IF;
    RAISE NOTICE 'LOAD_TEST student_page_2 iteration=% rows=% total=% elapsed_ms=%',
      iteration, student_rows, max_total, round(elapsed_ms, 2);

    started_at := clock_timestamp();
    SELECT count(*), max(total_count)
      INTO student_rows, max_total
    FROM public.get_attendance_report(
      'LOAD-TEST-2026', '১ম বর্ষ', course_id, 'Load Student', 500, 0
    );
    elapsed_ms := EXTRACT(EPOCH FROM clock_timestamp() - started_at) * 1000;
    IF student_rows <> 500 OR max_total <> 700 THEN
      RAISE EXCEPTION 'Attendance report page 1 mismatch: rows %, total %.', student_rows, max_total;
    END IF;
    IF elapsed_ms > 15000 THEN
      RAISE EXCEPTION 'Attendance report page 1 exceeded 15s budget: % ms.', elapsed_ms;
    END IF;
    RAISE NOTICE 'LOAD_TEST attendance_report_page_1 iteration=% rows=% total=% elapsed_ms=%',
      iteration, student_rows, max_total, round(elapsed_ms, 2);
  END LOOP;

  SELECT count(*), sum(total_count)
    INTO session_rows, total_rows
  FROM public.get_attendance_session_summaries(
    ARRAY(
      SELECT id FROM public.attendance_sessions
      WHERE course_id = load_course_id
        AND course_title = 'Synthetic Load Test Course'
    )
  );

  IF session_rows <> 30 OR total_rows <> 21000 THEN
    RAISE EXCEPTION 'Attendance session summaries mismatch: sessions %, records %.',
      session_rows, total_rows;
  END IF;

  RAISE NOTICE 'LOAD_TEST PASS students=700 classes=30 attendance_rows=21000 sessions=%',
    session_rows;
END;
$load_test$;

ROLLBACK;
)::INTEGER
          + row_number() OVER (PARTITION BY attendance_session.id ORDER BY student.id)::INTEGER) % 10
      WHEN 0 THEN 'late'
      WHEN 1 THEN 'absent'
      ELSE 'present'
    END,
    developer_id
  FROM public.attendance_sessions attendance_session
  CROSS JOIN public.profiles student
  WHERE attendance_session.course_id = load_course_id
    AND attendance_session.course_title = 'Synthetic Load Test Course'
    AND student.email LIKE 'load-%@local.test';

  SELECT count(*) INTO total_rows
  FROM public.attendance_records record
  JOIN public.attendance_sessions attendance_session ON attendance_session.id = record.session_id
  WHERE attendance_session.course_id = load_course_id;

  IF total_rows <> 21000 THEN
    RAISE EXCEPTION 'Expected 21,000 synthetic attendance records; found %.', total_rows;
  END IF;

  -- Verify the first and second pages of the server-side student list.
  FOR iteration IN 1..3 LOOP
    started_at := clock_timestamp();
    SELECT count(*), max(total_count)
      INTO student_rows, max_total
    FROM public.get_student_management_page('Load Student', 'LOAD-TEST-2026', '১ম বর্ষ', 500, 0);
    elapsed_ms := EXTRACT(EPOCH FROM clock_timestamp() - started_at) * 1000;
    IF student_rows <> 500 OR max_total <> 700 THEN
      RAISE EXCEPTION 'Student page 1 mismatch: rows %, total %.', student_rows, max_total;
    END IF;
    IF elapsed_ms > 15000 THEN
      RAISE EXCEPTION 'Student page 1 exceeded 15s budget: % ms.', elapsed_ms;
    END IF;
    RAISE NOTICE 'LOAD_TEST student_page_1 iteration=% rows=% total=% elapsed_ms=%',
      iteration, student_rows, max_total, round(elapsed_ms, 2);

    started_at := clock_timestamp();
    SELECT count(*), max(total_count)
      INTO student_rows, max_total
    FROM public.get_student_management_page('Load Student', 'LOAD-TEST-2026', '১ম বর্ষ', 500, 500);
    elapsed_ms := EXTRACT(EPOCH FROM clock_timestamp() - started_at) * 1000;
    IF student_rows <> 200 OR max_total <> 700 THEN
      RAISE EXCEPTION 'Student page 2 mismatch: rows %, total %.', student_rows, max_total;
    END IF;
    IF elapsed_ms > 15000 THEN
      RAISE EXCEPTION 'Student page 2 exceeded 15s budget: % ms.', elapsed_ms;
    END IF;
    RAISE NOTICE 'LOAD_TEST student_page_2 iteration=% rows=% total=% elapsed_ms=%',
      iteration, student_rows, max_total, round(elapsed_ms, 2);

    started_at := clock_timestamp();
    SELECT count(*), max(total_count)
      INTO student_rows, max_total
    FROM public.get_attendance_report(
      'LOAD-TEST-2026', '১ম বর্ষ', course_id, 'Load Student', 500, 0
    );
    elapsed_ms := EXTRACT(EPOCH FROM clock_timestamp() - started_at) * 1000;
    IF student_rows <> 500 OR max_total <> 700 THEN
      RAISE EXCEPTION 'Attendance report page 1 mismatch: rows %, total %.', student_rows, max_total;
    END IF;
    IF elapsed_ms > 15000 THEN
      RAISE EXCEPTION 'Attendance report page 1 exceeded 15s budget: % ms.', elapsed_ms;
    END IF;
    RAISE NOTICE 'LOAD_TEST attendance_report_page_1 iteration=% rows=% total=% elapsed_ms=%',
      iteration, student_rows, max_total, round(elapsed_ms, 2);
  END LOOP;

  SELECT count(*), sum(total_count)
    INTO session_rows, total_rows
  FROM public.get_attendance_session_summaries(
    ARRAY(
      SELECT id FROM public.attendance_sessions
      WHERE course_id = load_course_id
        AND course_title = 'Synthetic Load Test Course'
    )
  );

  IF session_rows <> 30 OR total_rows <> 21000 THEN
    RAISE EXCEPTION 'Attendance session summaries mismatch: sessions %, records %.',
      session_rows, total_rows;
  END IF;

  RAISE NOTICE 'LOAD_TEST PASS students=700 classes=30 attendance_rows=21000 sessions=%',
    session_rows;
END;
$load_test$;

ROLLBACK;
