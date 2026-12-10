-- Delete only the uniquely named concurrent synthetic fixture.
DO $cleanup$
DECLARE
  v_course_id UUID;
  v_developer_id UUID;
BEGIN
  SELECT completed_user_id INTO v_developer_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE AND completed_at IS NOT NULL;
  IF v_developer_id IS NULL THEN
    RAISE EXCEPTION 'CI Developer bootstrap identity is missing during cleanup.';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_developer_id::text, TRUE);
  SELECT id INTO v_course_id FROM public.courses WHERE code='CONCURRENT-LOAD-001';
  IF v_course_id IS NOT NULL THEN
    DELETE FROM public.attendance_sessions WHERE course_id=v_course_id
      AND course_title='Concurrent Synthetic Load Course';
    DELETE FROM public.courses WHERE id=v_course_id;
  END IF;
  DELETE FROM auth.users WHERE email LIKE 'concurrent-load-%@local.test';
  DELETE FROM public.academic_sessions WHERE session_name='LOAD-CONCURRENT-2026';
  IF EXISTS (SELECT 1 FROM public.profiles WHERE email LIKE 'concurrent-load-%@local.test')
     OR EXISTS (SELECT 1 FROM public.attendance_sessions WHERE course_title='Concurrent Synthetic Load Course') THEN
    RAISE EXCEPTION 'Concurrent synthetic fixture cleanup was incomplete.';
  END IF;
END;
$cleanup$;
