-- Rollback-only regression tests for migration 018.
BEGIN;

DO $$
DECLARE
  admin_id UUID;
  student_id UUID;
  routine_id UUID;
  material_id UUID;
  course_code TEXT;
  write_rejected BOOLEAN;
BEGIN
  SELECT id INTO admin_id FROM public.profiles
  WHERE role IN ('department_admin','super_admin','admin') AND status='active'
  ORDER BY CASE role WHEN 'super_admin' THEN 1 WHEN 'department_admin' THEN 2 ELSE 3 END
  LIMIT 1;
  SELECT id INTO student_id FROM public.profiles
  WHERE role='student' AND status='active' LIMIT 1;
  SELECT code INTO course_code FROM public.courses ORDER BY code LIMIT 1;

  IF admin_id IS NULL OR student_id IS NULL OR course_code IS NULL THEN
    RAISE EXCEPTION 'Required active fixtures/course missing.';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.class_routines
    (day_of_week,start_time,end_time,course_code,course_title,teacher_name,room_number,semester,is_published,author_id)
  VALUES ('রবিবার','09:00','10:00',course_code,'Regression course','Regression teacher','Test room','Test semester',true,student_id)
  RETURNING id INTO routine_id;

  IF (SELECT author_id FROM public.class_routines WHERE id=routine_id) <> admin_id THEN
    RAISE EXCEPTION 'Routine author must be derived from auth.uid().';
  END IF;

  INSERT INTO public.study_materials
    (title,description,course_code,course_title,semester,file_url,file_name,is_published,uploaded_by,uploader_name)
  VALUES ('Regression material','Test',course_code,'Test course','Test semester','https://example.org/test.pdf','test.pdf',true,student_id,'Spoofed')
  RETURNING id INTO material_id;

  IF (SELECT uploaded_by FROM public.study_materials WHERE id=material_id) <> admin_id
     OR (SELECT uploader_name FROM public.study_materials WHERE id=material_id) IS NULL THEN
    RAISE EXCEPTION 'Material uploader metadata must be server-derived.';
  END IF;

  RAISE NOTICE 'PASS: Department Admin can create academic content; author/uploader metadata is server-derived.';
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', student_id::text, true);
  SET LOCAL ROLE authenticated;

  IF EXISTS (SELECT 1 FROM public.class_routines WHERE id=routine_id) = false THEN
    RAISE EXCEPTION 'Published routine should be readable by students.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.study_materials WHERE id=material_id) = false THEN
    RAISE EXCEPTION 'Published material should be readable by students.';
  END IF;

  write_rejected := false;
  BEGIN
    INSERT INTO public.class_routines
      (day_of_week,start_time,end_time,course_code,course_title,teacher_name,room_number,semester,is_published,author_id)
    VALUES ('সোমবার','10:00','11:00',course_code,'Forbidden','Forbidden','Test','Test',true,student_id);
  EXCEPTION WHEN OTHERS THEN
    write_rejected := true;
  END;
  IF NOT write_rejected THEN
    RAISE EXCEPTION 'Student routine write unexpectedly succeeded.';
  END IF;
  RAISE NOTICE 'PASS: Student can read published academic content but cannot create routines.';
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'anon', true);
  SET LOCAL ROLE anon;
  IF EXISTS (SELECT 1 FROM public.class_routines WHERE id=routine_id) = false
     OR EXISTS (SELECT 1 FROM public.study_materials WHERE id=material_id) = false THEN
    RAISE EXCEPTION 'Published academic content should be publicly readable.';
  END IF;
  RAISE NOTICE 'PASS: Anonymous visitors can read published academic content.';
  RESET ROLE;
END $$;

ROLLBACK;
