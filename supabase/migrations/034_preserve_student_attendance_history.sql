-- Preserve institutional attendance history when a student account is removed.
-- Students with attendance records must be deactivated, not hard-deleted.

BEGIN;

CREATE OR REPLACE FUNCTION public.prevent_student_delete_with_attendance_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
BEGIN
  IF OLD.role = 'student'
     AND EXISTS (
       SELECT 1
       FROM public.attendance_records AS record
       WHERE record.student_id = OLD.id
     ) THEN
    RAISE EXCEPTION
      'This student has attendance history. Deactivate the account instead of deleting the profile.';
  END IF;

  RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION public.prevent_student_delete_with_attendance_history()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_prevent_student_history_delete
  ON public.profiles;

CREATE TRIGGER profiles_prevent_student_history_delete
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_student_delete_with_attendance_history();

-- Defense in depth: even if a future code path bypasses the trigger, the FK
-- must not cascade-delete attendance records when a student profile is removed.
ALTER TABLE public.attendance_records
  DROP CONSTRAINT IF EXISTS attendance_records_student_id_fkey;

ALTER TABLE public.attendance_records
  ADD CONSTRAINT attendance_records_student_id_fkey
  FOREIGN KEY (student_id)
  REFERENCES public.profiles(id)
  ON DELETE RESTRICT;

COMMIT;
