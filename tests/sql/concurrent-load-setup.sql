-- Concurrent load fixture: 700 synthetic students, 30 classes, 21,000 records.
-- Disposable local Supabase only. Teardown runs in an always() CI step.
DO $fixture$
DECLARE
  developer_id UUID;
  v_course_id UUID;
BEGIN
  SELECT completed_user_id INTO developer_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE AND completed_at IS NOT NULL;
  IF developer_id IS NULL THEN
    RAISE EXCEPTION 'CI Developer bootstrap identity is missing.';
  END IF;

  -- Simulate the authenticated CI Developer request context for guarded DDL fixtures.
  PERFORM set_config('request.jwt.claim.sub', developer_id::text, TRUE);
  IF EXISTS (SELECT 1 FROM public.profiles WHERE email LIKE 'concurrent-load-%@local.test')
     OR EXISTS (SELECT 1 FROM public.courses WHERE code = 'CONCURRENT-LOAD-001') THEN
    RAISE EXCEPTION 'Concurrent load fixture already exists; refusing to overwrite.';
  END IF;

  INSERT INTO public.academic_sessions (session_name, available_years, is_active)
  VALUES ('LOAD-CONCURRENT-2026', ARRAY[1]::SMALLINT[], TRUE);

  INSERT INTO public.courses (code, title, semester, credits)
  VALUES ('CONCURRENT-LOAD-001', 'Concurrent Synthetic Load Course', '১ম বর্ষ', 3.0)
  RETURNING id INTO v_course_id;

  INSERT INTO auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  SELECT gen_random_uuid(), 'authenticated', 'authenticated',
    'concurrent-load-' || lpad(g::text, 4, '0') || '@local.test', '', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'full_name', 'Concurrent Load Student ' || lpad(g::text, 4, '0'),
      'account_type', 'student',
      'roll_number', 'CL-' || lpad(g::text, 4, '0'),
      'reg_number', 'CL-REG-' || lpad(g::text, 4, '0'),
      'session', 'LOAD-CONCURRENT-2026',
      'batch', 'LOAD-CONCURRENT',
      'semester', '১ম বর্ষ',
      'phone', '+8801910' || lpad(g::text, 6, '0'),
      'guardian_phone', '+8801810' || lpad(g::text, 6, '0')
    ),
    now(), now()
  FROM generate_series(1, 700) AS g;

  UPDATE public.profiles
  SET status = 'active'
  WHERE email LIKE 'concurrent-load-%@local.test' AND role = 'student';
  IF (SELECT count(*) FROM public.profiles WHERE email LIKE 'concurrent-load-%@local.test' AND role='student' AND status='active') <> 700 THEN
    RAISE EXCEPTION 'Expected exactly 700 active synthetic students.';
  END IF;

  INSERT INTO public.attendance_sessions (
    class_date, course_id, course_title, semester, start_time, creator_id, late_credit_rule
  )
  SELECT DATE '2026-02-01' + g, v_course_id, 'Concurrent Synthetic Load Course',
    '১ম বর্ষ', '10:00', developer_id, 0.50
  FROM generate_series(1, 30) AS g;

  INSERT INTO public.attendance_records (session_id, student_id, status, recorded_by)
  SELECT s.id, p.id,
    CASE ((regexp_replace(p.roll_number, '[^0-9]', '', 'g')::INTEGER
      + row_number() OVER (PARTITION BY s.id ORDER BY p.id)::INTEGER) % 10)
      WHEN 0 THEN 'late' WHEN 1 THEN 'absent' ELSE 'present' END,
    developer_id
  FROM public.attendance_sessions s
  CROSS JOIN public.profiles p
  WHERE s.course_id = v_course_id
    AND s.course_title = 'Concurrent Synthetic Load Course'
    AND p.email LIKE 'concurrent-load-%@local.test';

  IF (SELECT count(*) FROM public.attendance_records r
      JOIN public.attendance_sessions s ON s.id=r.session_id
      WHERE s.course_id=v_course_id) <> 21000 THEN
    RAISE EXCEPTION 'Expected exactly 21,000 synthetic attendance records.';
  END IF;
END;
$fixture$;
