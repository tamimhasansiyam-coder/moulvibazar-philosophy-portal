-- Restrict profile visibility to the account owner and active department staff.
-- Students must not enumerate other students' personal/contact details.
-- Active teachers and department administrators can read ordinary student/staff
-- profiles for authorized department operations. Only the designated Developer
-- receives the super_admin role from current_user_role(); all other Super Admin
-- profile rows remain hidden from every other account.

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
      role IS DISTINCT FROM 'super_admin'
      AND (
        (SELECT public.current_user_role()) IN (
          'department_admin',
          'super_admin'
        )
        OR (
          (SELECT public.current_user_role()) = 'teacher'
          AND role = 'student'
        )
      )
    )
  );

COMMIT;
