-- Transactional regression checks for migration 015.
-- Run only after migration 015. Every profile UPDATE attempted here is expected
-- to be rejected by the trigger; the transaction is rolled back at the end.

BEGIN;

DO $developer_invariant_tests$
DECLARE
  developer_id UUID;
  department_admin_id UUID;
  student_id UUID;
  teacher_id UUID;
  blocked BOOLEAN;
  rejection_message TEXT;
  signup_definition TEXT;
BEGIN
  SELECT completed_user_id
    INTO developer_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE
    AND completed_at IS NOT NULL;

  SELECT id INTO department_admin_id
  FROM public.profiles
  WHERE role = 'department_admin'
    AND status = 'active'
  LIMIT 1;

  SELECT id INTO student_id
  FROM public.profiles
  WHERE role = 'student'
    AND status = 'active'
  LIMIT 1;

  SELECT id INTO teacher_id
  FROM public.profiles
  WHERE role = 'teacher'
    AND status = 'active'
  LIMIT 1;

  IF developer_id IS NULL OR department_admin_id IS NULL OR student_id IS NULL OR teacher_id IS NULL THEN
    RAISE EXCEPTION 'Test prerequisites missing: Developer, active Department Admin, active Teacher and active Student are required.';
  END IF;

  PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);
  PERFORM set_config('request.jwt.claim.sub', department_admin_id::TEXT, TRUE);

  IF public.is_designated_developer() THEN
    RAISE EXCEPTION 'FAIL: Department Admin was recognized as Developer.';
  END IF;

  blocked := FALSE;
  rejection_message := NULL;
  BEGIN
    UPDATE public.profiles SET role = 'super_admin' WHERE id = student_id;
  EXCEPTION WHEN OTHERS THEN
    rejection_message := SQLERRM;
    blocked := rejection_message LIKE '%Only the designated Developer account may hold the Super Admin role%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Department Admin role escalation was not rejected by the Developer guard. Error: %', rejection_message;
  END IF;

  PERFORM set_config('request.jwt.claim.sub', developer_id::TEXT, TRUE);
  IF NOT public.is_designated_developer() OR NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'FAIL: The bound Developer account was not recognized as the sole Super Admin.';
  END IF;

  blocked := FALSE;
  rejection_message := NULL;
  BEGIN
    UPDATE public.profiles SET role = 'department_admin' WHERE id = developer_id;
  EXCEPTION WHEN OTHERS THEN
    rejection_message := SQLERRM;
    blocked := rejection_message LIKE '%designated Developer account cannot be changed or deactivated%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Developer self-demotion was not rejected. Error: %', rejection_message;
  END IF;

  blocked := FALSE;
  rejection_message := NULL;
  BEGIN
    UPDATE public.profiles SET status = 'inactive' WHERE id = developer_id;
  EXCEPTION WHEN OTHERS THEN
    rejection_message := SQLERRM;
    blocked := rejection_message LIKE '%designated Developer account cannot be changed or deactivated%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Developer deactivation was not rejected. Error: %', rejection_message;
  END IF;

  PERFORM set_config('request.jwt.claim.sub', department_admin_id::TEXT, TRUE);
  blocked := FALSE;
  rejection_message := NULL;
  BEGIN
    UPDATE public.profiles SET status = 'inactive' WHERE id = developer_id;
  EXCEPTION WHEN OTHERS THEN
    rejection_message := SQLERRM;
    blocked := rejection_message LIKE '%designated Developer account cannot be changed or deactivated%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Department Admin was able to deactivate Developer. Error: %', rejection_message;
  END IF;

  SELECT pg_get_functiondef('public.handle_new_auth_user()'::regprocedure)
    INTO signup_definition;

  IF signup_definition ILIKE '%raw_user_meta_data->>''role''%' THEN
    RAISE EXCEPTION 'FAIL: Signup trigger appears to trust client-supplied role metadata.';
  END IF;

  -- A backend service-role JWT must not be able to create a second Super Admin.
  PERFORM set_config('request.jwt.claim.sub', '', TRUE);
  PERFORM set_config('request.jwt.claim.role', 'service_role', TRUE);
  blocked := FALSE;
  rejection_message := NULL;
  BEGIN
    UPDATE public.profiles SET role = 'super_admin' WHERE id = student_id;
  EXCEPTION WHEN OTHERS THEN
    rejection_message := SQLERRM;
    blocked := rejection_message LIKE '%Only the designated Developer account may hold the Super Admin role%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: service_role could promote a second Super Admin. Error: %', rejection_message;
  END IF;

  -- A service-role INSERT must be blocked before table constraints are evaluated.
  blocked := FALSE;
  rejection_message := NULL;
  BEGIN
    INSERT INTO public.profiles (id, role, status, email, phone)
    VALUES (student_id, 'super_admin', 'active',
            'blocked-super-admin-insert@example.invalid', '+10000000000');
  EXCEPTION WHEN OTHERS THEN
    rejection_message := SQLERRM;
    blocked := rejection_message LIKE '%Only the designated Developer account may hold the Super Admin role%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: service_role could INSERT a second Super Admin. Error: %', rejection_message;
  END IF;

  -- Updating only the Developer ID must still fire the role/status guard.
  blocked := FALSE;
  rejection_message := NULL;
  BEGIN
    UPDATE public.profiles SET id = student_id WHERE id = developer_id;
  EXCEPTION WHEN OTHERS THEN
    rejection_message := SQLERRM;
    blocked := rejection_message LIKE '%designated Developer account cannot be changed or deactivated%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Developer identity could be changed without a role/status update. Error: %', rejection_message;
  END IF;

  -- The service role must not be able to rewrite the private binding.
  blocked := FALSE;
  rejection_message := NULL;
  BEGIN
    UPDATE public.super_admin_bootstrap_state
    SET completed_user_id = department_admin_id
    WHERE singleton = TRUE;
  EXCEPTION WHEN OTHERS THEN
    rejection_message := SQLERRM;
    blocked := rejection_message LIKE '%Developer bootstrap binding is immutable%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: service_role could rewrite the Developer bootstrap binding. Error: %', rejection_message;
  END IF;

  PERFORM set_config('request.jwt.claim.sub', department_admin_id::TEXT, TRUE);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);

  IF EXISTS (
    SELECT 1
    FROM public.teacher_applications
    WHERE user_id = developer_id
      AND is_private IS DISTINCT FROM TRUE
  ) THEN
    RAISE EXCEPTION 'FAIL: Developer teacher application is not private.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.teachers
    WHERE profile_id = developer_id
      AND (is_private IS DISTINCT FROM TRUE OR is_active IS DISTINCT FROM FALSE)
  ) THEN
    RAISE EXCEPTION 'FAIL: Developer teacher-directory row is not private and inactive.';
  END IF;

  RAISE NOTICE 'PASS: single Developer identity, no second Super Admin, no self-demotion, no Developer deactivation, no client role-metadata escalation.';
END
$developer_invariant_tests$;


-- Exercise the real SELECT policies as an authenticated Department Admin.
-- The JWT subject is still the Department Admin selected in the first test block.
SET LOCAL ROLE authenticated;

DO $developer_visibility_tests$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'super_admin') THEN
    RAISE EXCEPTION 'FAIL: Department Admin can read the Super Admin profile.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.teacher_applications WHERE is_private = TRUE) THEN
    RAISE EXCEPTION 'FAIL: Department Admin can read a private Developer teacher application.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.teachers WHERE is_private = TRUE) THEN
    RAISE EXCEPTION 'FAIL: Department Admin can read a private Developer teacher-directory row.';
  END IF;

  IF public.is_designated_developer() THEN
    RAISE EXCEPTION 'FAIL: Department Admin can pass the Developer identity RPC.';
  END IF;

  RAISE NOTICE 'PASS: Department Admin cannot read the Developer profile, teacher application or teacher-directory row.';
END
$developer_visibility_tests$;

RESET ROLE;


-- Exercise the same restrictive SELECT policies in a real authenticated Student session.
-- The Student JWT subject is selected from an active fixture; no profile data is changed.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::TEXT FROM public.profiles WHERE role = 'student' AND status = 'active' LIMIT 1),
  TRUE
);
SET LOCAL ROLE authenticated;

DO $student_visibility_tests$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'super_admin') THEN
    RAISE EXCEPTION 'FAIL: Student can read the Super Admin profile.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.teacher_applications WHERE is_private = TRUE) THEN
    RAISE EXCEPTION 'FAIL: Student can read a private Developer teacher application.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.teachers WHERE is_private = TRUE) THEN
    RAISE EXCEPTION 'FAIL: Student can read a private Developer teacher-directory row.';
  END IF;

  IF public.is_designated_developer() OR public.is_super_admin() THEN
    RAISE EXCEPTION 'FAIL: Student can pass the Developer/Super Admin identity checks.';
  END IF;

  RAISE NOTICE 'PASS: Student cannot read the Developer profile, private teacher application or private teacher-directory row, and is not recognized as Developer/Super Admin.';
END
$student_visibility_tests$;

RESET ROLE;


-- Exercise the restrictive SELECT policies in a real authenticated Teacher session.
SELECT set_config('request.jwt.claim.sub',
  (SELECT id::TEXT FROM public.profiles WHERE role = 'teacher' AND status = 'active' LIMIT 1),
  TRUE);
SELECT set_config('request.jwt.claim.role', 'authenticated', TRUE);
SET LOCAL ROLE authenticated;

DO $teacher_visibility_tests$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'super_admin') THEN
    RAISE EXCEPTION 'FAIL: Teacher can read the Super Admin profile.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.teacher_applications WHERE is_private = TRUE) THEN
    RAISE EXCEPTION 'FAIL: Teacher can read a private Developer teacher application.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.teachers WHERE is_private = TRUE) THEN
    RAISE EXCEPTION 'FAIL: Teacher can read a private Developer teacher-directory row.';
  END IF;

  IF public.is_designated_developer() OR public.is_super_admin() THEN
    RAISE EXCEPTION 'FAIL: Teacher can pass the Developer/Super Admin identity checks.';
  END IF;

  RAISE NOTICE 'PASS: Teacher cannot read the Developer profile, private teacher application or private teacher-directory row, and is not recognized as Developer/Super Admin.';
END
$teacher_visibility_tests$;

RESET ROLE;


-- Capture anonymous grants before switching role: anon may not inspect protected tables.
SELECT set_config('test.anon_profiles_select',
  has_table_privilege('anon', 'public.profiles', 'SELECT')::TEXT, TRUE);
SELECT set_config('test.anon_applications_select',
  has_table_privilege('anon', 'public.teacher_applications', 'SELECT')::TEXT, TRUE);
SELECT set_config('test.anon_teachers_select',
  has_table_privilege('anon', 'public.teachers', 'SELECT')::TEXT, TRUE);
SELECT set_config('test.anon_developer_rpc',
  has_function_privilege('anon', 'public.is_designated_developer()', 'EXECUTE')::TEXT, TRUE);
SELECT set_config('test.anon_super_admin_rpc',
  has_function_privilege('anon', 'public.is_super_admin()', 'EXECUTE')::TEXT, TRUE);

-- Exercise anonymous Visitor access. PostgreSQL denies any table without a grant;
-- where a grant exists, RLS must hide the protected rows.
SELECT set_config('request.jwt.claim.sub', '', TRUE);
SELECT set_config('request.jwt.claim.role', 'anon', TRUE);
SET LOCAL ROLE anon;

DO $visitor_visibility_tests$
BEGIN
  IF current_setting('test.anon_profiles_select')::BOOLEAN THEN
    IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'super_admin') THEN
      RAISE EXCEPTION 'FAIL: Visitor can read the Super Admin profile.';
    END IF;
  END IF;

  IF current_setting('test.anon_applications_select')::BOOLEAN THEN
    IF EXISTS (SELECT 1 FROM public.teacher_applications WHERE is_private = TRUE) THEN
      RAISE EXCEPTION 'FAIL: Visitor can read a private Developer teacher application.';
    END IF;
  END IF;

  IF current_setting('test.anon_teachers_select')::BOOLEAN THEN
    IF EXISTS (SELECT 1 FROM public.teachers WHERE is_private = TRUE) THEN
      RAISE EXCEPTION 'FAIL: Visitor can read a private Developer teacher-directory row.';
    END IF;
  END IF;

  IF current_setting('test.anon_developer_rpc')::BOOLEAN THEN
    IF public.is_designated_developer() THEN
      RAISE EXCEPTION 'FAIL: Visitor can pass the Developer identity check.';
    END IF;
  END IF;

  IF current_setting('test.anon_super_admin_rpc')::BOOLEAN THEN
    IF public.is_super_admin() THEN
      RAISE EXCEPTION 'FAIL: Visitor can pass the Super Admin identity check.';
    END IF;
  END IF;

  RAISE NOTICE 'PASS: Visitor cannot read protected Developer records or pass Developer/Super Admin identity checks.';
END
$visitor_visibility_tests$;

RESET ROLE;

ROLLBACK;
