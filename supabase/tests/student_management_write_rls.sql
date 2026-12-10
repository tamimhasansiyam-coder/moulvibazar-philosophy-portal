-- Transactional tests for migration 031.
-- Run only after migrations 030 and 031 in a staging/test database.
-- All data changes are rolled back at the end.

BEGIN;

-- Teacher can use the bounded student-management RPC.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::text FROM public.profiles
   WHERE role = 'teacher' AND status = 'active'
   ORDER BY created_at LIMIT 1),
  true
);
SET LOCAL ROLE authenticated;
SELECT count(*) AS teacher_student_rows
FROM public.get_student_management_page(NULL, NULL, NULL, 50, 0);

-- Teacher may change a student's account status, but may not change private
-- or institution-controlled fields outside the allowed editor.
DO $test$
DECLARE
  target_student UUID;
  blocked BOOLEAN := false;
  error_message TEXT;
BEGIN
  SELECT id INTO target_student
  FROM public.profiles
  WHERE role = 'student' AND status = 'active'
  ORDER BY created_at
  LIMIT 1;

  IF target_student IS NOT NULL THEN
    UPDATE public.profiles SET status = 'inactive' WHERE id = target_student;
    UPDATE public.profiles SET status = 'active' WHERE id = target_student;

    BEGIN
      UPDATE public.profiles
      SET address = COALESCE(address, '') || ' test'
      WHERE id = target_student;
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
      blocked := error_message LIKE 'Teachers may update only the permitted student information fields.%';
    END;

    IF NOT blocked THEN
      RAISE EXCEPTION 'Teacher field-scope protection did not block address modification.';
    END IF;
  ELSE
    RAISE NOTICE 'No active student fixture found; teacher write checks skipped.';
  END IF;
END;
$test$;
RESET ROLE;

-- A student must not enumerate the student-management RPC or alter academic
-- identity fields on their own profile.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::text FROM public.profiles
   WHERE role = 'student' AND status = 'active'
   ORDER BY created_at LIMIT 1),
  true
);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE
  blocked BOOLEAN := false;
  error_message TEXT;
BEGIN
  BEGIN
    PERFORM 1 FROM public.get_student_management_page(NULL, NULL, NULL, 50, 0);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'You are not authorized to view student management data.%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Student-management RPC unexpectedly allowed a student account.';
  END IF;

  blocked := false;
  BEGIN
    UPDATE public.profiles
    SET roll_number = COALESCE(roll_number, '') || '_test'
    WHERE id = auth.uid();
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    blocked := error_message LIKE 'Students cannot change institution-managed academic identity or account status fields.%';
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Student self-edit unexpectedly changed an institution-managed roll number.';
  END IF;
END;
$test$;
RESET ROLE;

ROLLBACK;
