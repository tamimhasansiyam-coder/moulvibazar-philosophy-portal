-- Add the teacher role without changing existing student/admin records.
-- Teachers remain distinct from admins; public.is_admin() continues to grant
-- administrative privileges only to active users whose role is exactly 'admin'.

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('student', 'teacher', 'admin'));
