-- Synthetic load regression test: 700 students x 30 classes = 21,000 attendance rows.
-- Disposable local Supabase only. Synthetic rows are deleted before commit.
DO $load_test$
DECLARE
  developer_id UUID;
  load_session_id UUID;
  load_course_id UUID;
  load_offering_id UUID;
  teacher_id UUID;
  teacher_directory_id UUID;
  teacher_session_id UUID;
  teacher_student_id UUID;
  unassigned_student_id UUID;
  original_phone TEXT;
  original_guardian_phone TEXT;
  current_phone TEXT;
  current_guardian_phone TEXT;
  visible_rows BIGINT;
  visible_contacts BIGINT;
  visible_student UUID;
  exposed_contacts BIGINT;
  blocked BOOLEAN := FALSE;
  error_message TEXT;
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

  IF POSITION(
    'guardian_email' IN LOWER(
      pg_get_function_result(
        'public.get_student_management_page(text,text,text,integer,integer)'::REGPROCEDURE
      )
    )
  ) > 0 THEN
    RAISE EXCEPTION 'Guardian email must not be part of the student-management RPC contract.';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', developer_id::text, TRUE);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);

  INSERT INTO public.academic_sessions (session_name, available_years, is_active)
  VALUES ('LOAD-TEST-2026', ARRAY[1]::SMALLINT[], TRUE)
  RETURNING id INTO load_session_id;

  INSERT INTO public.courses (code, title, semester, credits)
  VALUES ('LOAD-PHI-001', 'Synthetic Load Test Course', '১ম বর্ষ', 3.0)
  RETURNING id INTO load_course_id;

  INSERT INTO public.course_offerings (course_id, academic_session_id, year)
  VALUES (load_course_id, load_session_id, 1)
  RETURNING id INTO load_offering_id;

  -- The trusted Auth trigger creates each linked pending student profile.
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
    CASE (
      regexp_replace(student.roll_number, '[^0-9]', '', 'g')::INTEGER
      + row_number() OVER (PARTITION BY attendance_session.id ORDER BY student.id)::INTEGER
    ) % 10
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

  -- Verify both pages of the server-side student list and the attendance report.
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
      'LOAD-TEST-2026', '১ম বর্ষ', load_course_id, 'Load Student', 500, 0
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

  -- Verify teacher student-management privacy and ownership boundaries.
  INSERT INTO auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), 'authenticated', 'authenticated',
    'teacher-scope-test@local.test', '', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Teacher Scope Test","account_type":"teacher","designation":"Lecturer","academic_qualification":"M.A.","phone":"+8801700000099"}'::jsonb,
    now(), now()
  )
  RETURNING id INTO teacher_id;

  UPDATE public.profiles
  SET status = 'active'
  WHERE id = teacher_id AND role = 'teacher';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Synthetic teacher profile was not created or activated.';
  END IF;

  SELECT id INTO teacher_directory_id
  FROM public.teachers
  WHERE profile_id = teacher_id AND is_active = TRUE;

  IF teacher_directory_id IS NULL THEN
    INSERT INTO public.teachers (
      profile_id, full_name, designation, academic_qualification, is_active
    )
    SELECT id, full_name, 'Lecturer', 'M.A.', TRUE
    FROM public.profiles
    WHERE id = teacher_id
    RETURNING id INTO teacher_directory_id;
  END IF;

  INSERT INTO public.class_routines (
    day_of_week, start_time, end_time, course_code, course_title,
    teacher_name, room_number, semester, is_published, author_id,
    teacher_id, course_offering_id
  )
  SELECT
    'রবিবার', '11:00', '12:00', course.code, course.title,
    'Teacher Scope Test', 'Test Room', 'LOAD-TEST-2026', TRUE,
    developer_id, teacher_directory_id, load_offering_id
  FROM public.courses AS course
  WHERE course.id = load_course_id;

  INSERT INTO public.attendance_sessions (
    class_date, course_id, course_title, semester, start_time,
    creator_id, late_credit_rule, course_offering_id
  ) VALUES (
    DATE '2026-12-01', load_course_id, 'Teacher Scope Test Session',
    '১ম বর্ষ', '11:00', developer_id, 0.50, load_offering_id
  )
  RETURNING id INTO teacher_session_id;

  INSERT INTO public.attendance_records (session_id, student_id, status, recorded_by)
  SELECT teacher_session_id, id, 'present', teacher_id
  FROM public.profiles
  WHERE email = 'load-0001@local.test' AND role = 'student';

  SELECT id, phone, guardian_phone
  INTO teacher_student_id, original_phone, original_guardian_phone
  FROM public.profiles
  WHERE email = 'load-0001@local.test' AND role = 'student';

  SELECT id INTO unassigned_student_id
  FROM public.profiles
  WHERE email = 'load-0002@local.test' AND role = 'student';

  UPDATE public.profiles
  SET semester = '২য় বর্ষ'
  WHERE id = unassigned_student_id;

  PERFORM set_config('request.jwt.claim.sub', teacher_id::text, TRUE);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);
  EXECUTE 'SET LOCAL ROLE authenticated';

  SELECT count(*), count(*) FILTER (
    WHERE email IS NOT NULL OR phone IS NOT NULL OR guardian_phone IS NOT NULL
  ), (array_agg(id))[1]
  INTO visible_rows, visible_contacts, visible_student
  FROM public.get_student_management_page('Load Student 0001', 'LOAD-TEST-2026', '১ম বর্ষ', 50, 0);

  IF visible_rows <> 1 OR visible_contacts <> 1 OR visible_student IS DISTINCT FROM teacher_student_id THEN
    RAISE EXCEPTION 'Teacher roster scope/contact access failed: rows %, rows with all contacts %, student %.',
      visible_rows, visible_contacts, visible_student;
  END IF;

  PERFORM public.update_student_profile(
    teacher_student_id, 'Load Student 0001', 'LOAD-0001', 'LOAD-REG-0001',
    'LOAD-TEST-2026', 'LOAD-TEST', '১ম বর্ষ',
    '+8801999999991', '+8801888888881', 'inactive'
  );
  PERFORM public.update_student_profile(
    teacher_student_id, 'Load Student 0001', 'LOAD-0001', 'LOAD-REG-0001',
    'LOAD-TEST-2026', 'LOAD-TEST', '১ম বর্ষ',
    '+8801999999991', '+8801888888881', 'active'
  );

  BEGIN
    PERFORM public.update_student_profile(
      unassigned_student_id, 'Unauthorized Change', 'LOAD-0002', 'LOAD-REG-0002',
      'LOAD-TEST-2026', 'LOAD-TEST', '১ম বর্ষ',
      '', '', 'inactive'
    );
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'Student account was not found or is not eligible for staff management.%';
  END;

  IF NOT blocked THEN
    RAISE EXCEPTION 'Teacher unexpectedly updated a student outside their attendance roster.';
  END IF;

  EXECUTE 'RESET ROLE';

  SELECT phone, guardian_phone
  INTO current_phone, current_guardian_phone
  FROM public.profiles
  WHERE id = teacher_student_id;

  IF current_phone IS DISTINCT FROM original_phone
     OR current_guardian_phone IS DISTINCT FROM original_guardian_phone THEN
    RAISE EXCEPTION 'Teacher update unexpectedly changed contact fields that are read-only for teachers.';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', developer_id::text, TRUE);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);

  UPDATE public.profiles
  SET semester = '১ম বর্ষ'
  WHERE id = unassigned_student_id;

  SELECT count(*) FILTER (
    WHERE email IS NOT NULL AND phone IS NOT NULL AND guardian_phone IS NOT NULL
  )
  INTO exposed_contacts
  FROM public.get_student_management_page('Load Student 0001', 'LOAD-TEST-2026', '১ম বর্ষ', 50, 0);

  IF exposed_contacts <> 1 THEN
    RAISE EXCEPTION 'Department/Super Admin contact access was not preserved.';
  END IF;

  DELETE FROM public.attendance_sessions WHERE id = teacher_session_id;
  DELETE FROM public.class_routines AS routine
  WHERE routine.teacher_id = teacher_directory_id
    AND routine.course_offering_id = load_offering_id;
  DELETE FROM public.teachers WHERE id = teacher_directory_id;
  DELETE FROM public.audit_logs WHERE actor_id = teacher_id;
  DELETE FROM auth.users WHERE id = teacher_id;

  -- Remove only the synthetic fixture rows before the statement commits.
  DELETE FROM public.attendance_sessions
  WHERE course_id = load_course_id
    AND course_title = 'Synthetic Load Test Course';

  DELETE FROM auth.users
  WHERE email LIKE 'load-%@local.test';

  DELETE FROM public.course_offerings WHERE id = load_offering_id;

  DELETE FROM public.courses
  WHERE id = load_course_id;

  DELETE FROM public.academic_sessions
  WHERE id = load_session_id;

  RAISE NOTICE 'LOAD_TEST PASS students=700 classes=30 attendance_rows=21000 sessions=%',
    session_rows;
END;
$load_test$;