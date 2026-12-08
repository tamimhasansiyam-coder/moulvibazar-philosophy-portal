-- Restrict client-side profile administration after the role hierarchy migration.
-- Department Admins may manage ordinary student/teacher profiles, but cannot
-- edit or delete Super Admin / Department Admin profile records.
-- Account deletion should be performed through trusted Supabase Auth administration.

-- Remove the legacy FOR ALL policy from migration 002. It would otherwise
-- continue granting Department Admins profile DELETE access.
DROP POLICY IF EXISTS "Admins have full access to profiles"
  ON public.profiles;

DROP POLICY IF EXISTS "Only admins can delete profiles"
  ON public.profiles;

DROP POLICY IF EXISTS "Users update own profile or admins update all"
  ON public.profiles;

CREATE POLICY "Users update own profile or authorized admins update ordinary accounts"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = id
    OR public.is_super_admin()
    OR (
      public.is_department_admin()
      AND role NOT IN ('department_admin', 'super_admin')
    )
  )
  WITH CHECK (
    auth.uid() = id
    OR public.is_super_admin()
    OR (
      public.is_department_admin()
      AND role NOT IN ('department_admin', 'super_admin')
    )
  );

-- Intentionally no client-side DELETE policy on profiles.
-- Supabase Auth user deletion cascades to profiles via profiles.id -> auth.users.id.
