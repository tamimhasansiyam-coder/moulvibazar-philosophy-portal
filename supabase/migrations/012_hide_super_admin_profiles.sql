-- Hide active Super Admin profile rows from every other authenticated account.
-- The Super Admin can read only their own profile row; other users cannot enumerate it.
-- Requires the role hierarchy from migration 007.

DROP POLICY IF EXISTS "Hide super admin profiles from other authenticated users"
  ON public.profiles;

CREATE POLICY "Hide super admin profiles from other authenticated users"
  ON public.profiles
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    role <> 'super_admin'
    OR id = auth.uid()
  );
