-- 029: Allow public reads of active sessions without querying protected profiles.
-- Keep the staff-only helper out of the anon policy entirely.
BEGIN;

DROP POLICY IF EXISTS "Public and staff can view academic sessions"
  ON public.academic_sessions;
DROP POLICY IF EXISTS "Anyone can view active academic sessions"
  ON public.academic_sessions;
DROP POLICY IF EXISTS "Authenticated staff can view all academic sessions"
  ON public.academic_sessions;

CREATE POLICY "Anyone can view active academic sessions"
ON public.academic_sessions
FOR SELECT
TO anon, authenticated
USING (is_active = true);

CREATE POLICY "Authenticated staff can view all academic sessions"
ON public.academic_sessions
FOR SELECT
TO authenticated
USING (
  is_active = true
  OR public.is_active_teacher_or_admin()
);

NOTIFY pgrst, 'reload schema';

COMMIT;
