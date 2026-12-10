-- Synthetic end-to-end test for teacher approval -> public directory sync.
-- Runs only against the disposable local Supabase database in GitHub Actions.
-- The Auth/profile/application/teacher rows are rolled back at the end.

DO $teacher_sync$
DECLARE
  fixture_id UUID := 'a0000000-0000-0000-0000-000000000002';
  developer_id UUID;
  profile_role TEXT;
  profile_status TEXT;
  application_status TEXT;
  directory_count INTEGER;
BEGIN
  SELECT completed_user_id
    INTO developer_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE
    AND completed_at IS NOT NULL;

  IF developer_id IS NULL THEN
    RAISE EXCEPTION 'Disposable CI Developer bootstrap identity is missing.';
  END IF;

  INSERT INTO auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) VALUES (
    fixture_id,
    'authenticated',
    'authenticated',
    'ci-teacher-sync@local.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'full_name', 'CI Teacher Sync Fixture',
      'account_type', 'teacher',
      'designation', 'Lecturer',
      'academic_qualification', 'MA',
      'phone', '+8801000000099'
    ),
    now(),
    now()
  );

  SELECT role, status
    INTO profile_role, profile_status
  FROM public.profiles
  WHERE id = fixture_id;

  IF profile_role IS DISTINCT FROM 'teacher'
     OR profile_status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Teacher signup did not create a pending teacher profile.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.teacher_applications
    WHERE user_id = fixture_id
      AND status = 'pending'
      AND designation = 'Lecturer'
      AND academic_qualification = 'MA'
  ) THEN
    RAISE EXCEPTION 'Teacher signup did not create the expected pending application.';
  END IF;

  -- Simulate the authorized Department Admin/Developer approval action.
  PERFORM set_config('request.jwt.claim.sub', developer_id::text, TRUE);

  UPDATE public.profiles
  SET status = 'active'
  WHERE id = fixture_id
    AND role = 'teacher'
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Synthetic teacher profile could not be activated.';
  END IF;

  SELECT status
    INTO application_status
  FROM public.teacher_applications
  WHERE user_id = fixture_id;

  SELECT count(*)
    INTO directory_count
  FROM public.teachers
  WHERE profile_id = fixture_id
    AND full_name = 'CI Teacher Sync Fixture'
    AND designation = 'Lecturer'
    AND academic_qualification = 'MA'
    AND is_active = TRUE;

  IF application_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Teacher application was not marked approved by the profile trigger.';
  END IF;

  IF directory_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one linked active directory row; found %.', directory_count;
  END IF;

  -- Remove only this synthetic fixture; the CI database is disposable.
  DELETE FROM public.teachers WHERE profile_id = fixture_id;
  DELETE FROM auth.users WHERE id = fixture_id;
END;
$teacher_sync$;
