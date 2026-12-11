-- Run after migration 034 in a staging/test database.
-- The attempted DELETE is caught and the transaction is rolled back.

BEGIN;

DO $test$
DECLARE
  target_student UUID;
  blocked BOOLEAN := false;
  error_message TEXT;
BEGIN
  SELECT record.student_id
  INTO target_student
  FROM public.attendance_records AS record
  JOIN public.profiles AS profile ON profile.id = record.student_id
  WHERE profile.role = 'student'
  ORDER BY record.created_at
  LIMIT 1;

  IF target_student IS NULL THEN
    RAISE NOTICE 'No student attendance fixture found; deletion-retention test skipped.';
    RETURN;
  END IF;

  BEGIN
    DELETE FROM public.profiles WHERE id = target_student;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'This student has attendance history.%';
  END;

  IF NOT blocked THEN
    RAISE EXCEPTION 'Student profile with attendance history was not protected from deletion.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = target_student) THEN
    RAISE EXCEPTION 'Student profile disappeared despite attendance retention guard.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.attendance_records WHERE student_id = target_student) THEN
    RAISE EXCEPTION 'Attendance history disappeared despite retention guard.';
  END IF;
END;
$test$;

ROLLBACK;
