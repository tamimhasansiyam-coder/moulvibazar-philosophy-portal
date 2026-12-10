-- Delete only the uniquely named concurrent synthetic fixture.
DO $cleanup$
DECLARE
  v_course_id UUID;
BEGIN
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
