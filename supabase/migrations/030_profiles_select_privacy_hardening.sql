-- Restrict profile visibility to the account owner and active department staff.
-- Students must not be able to enumerate other students' personal/contact details.
-- Active teachers and department administrators retain the access required for
-- legitimate student management. The designated Developer can still read their
-- own profile, but no other account can read the Developer profile.

BEGIN;

DROP POLICY IF EXISTS "Hide super admin profiles from all other users"
  ON public.profiles;

DROP POLICY IF EXISTS "Users read own profile or admins read all"
  ON public.profiles;

CREATE POLICY "Users read own profile and active staff read ordinary profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (
      role <> 'super_admin'
      AND (SELECT public.is_active_teacher_or_admin())
    )
  );

COMMIT;
