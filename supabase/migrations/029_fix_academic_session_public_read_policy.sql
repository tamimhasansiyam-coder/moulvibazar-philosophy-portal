-- 029: Allow public session reads without querying the protected profiles table.
-- The existing helper is SECURITY DEFINER, checks the caller's active role,
-- and is executable only by authenticated users.
BEGIN;

DROP POLICY IF EXISTS "Public and staff can view academic sessions"
  ON public.academic_sessions;

CREATE POLICY "Public and staff can view academic sessions"
ON public.academic_sessions
FOR SELECT
TO anon, authenticated
USING (
  is_active = true
  OR (
    auth.uid() IS NOT NULL
    AND public.is_active_teacher_or_admin()
  )
);

NOTIFY pgrst, 'reload schema';

COMMIT;
