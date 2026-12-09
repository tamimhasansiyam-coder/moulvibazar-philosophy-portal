-- Phase 1 security baseline for Supabase Auth-backed accounts.
-- This migration is additive and is NOT applied to production by this PR.
-- Review live triggers/policies and test on a staging project before deployment.

-- Keep the admin predicate independent of caller-controlled search_path.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.status = 'active'
  );
$$;

-- New Auth users are always students and start pending.
-- Never accept role/status from user-editable auth metadata.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    department,
    role,
    status
  )
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
      NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
      'New student'
    ),
    NEW.email,
    'দর্শন বিভাগ',
    'student',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM anon;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM authenticated;

-- Fail closed if another user-defined AFTER INSERT trigger already exists
-- on auth.users. It may already create profiles; blindly adding another can
-- create duplicate/conflicting profile paths. Inspect and reconcile first.
DO $block$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
      AND NOT tgisinternal
      AND tgname <> 'on_auth_user_created_profile'
      AND (tgtype & 4) = 4
      AND (tgtype & 2) = 0
  ) THEN
    RAISE EXCEPTION
      'A user-defined AFTER INSERT trigger already exists on auth.users. Review it before installing the department portal profile trigger.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
      AND tgname = 'on_auth_user_created_profile'
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER on_auth_user_created_profile
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_new_auth_user();
  END IF;
END;
$block$;

-- Defense in depth: a user cannot promote their own account or reactivate it.
CREATE OR REPLACE FUNCTION public.prevent_self_role_status_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() = OLD.id
     AND (
       NEW.role IS DISTINCT FROM OLD.role
       OR NEW.status IS DISTINCT FROM OLD.status
     ) THEN
    RAISE EXCEPTION 'Users cannot change their own role or account status'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DO $block$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.profiles'::regclass
      AND tgname = 'protect_profile_role_status'
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER protect_profile_role_status
      BEFORE UPDATE ON public.profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_self_role_status_change();
  END IF;
END;
$block$;

-- Comments are intended for signed-in users, not anonymous visitors.
DROP POLICY IF EXISTS "Authenticated users can read comments on accessible notices"
  ON public.notice_comments;

CREATE POLICY "Authenticated users can read comments on accessible notices"
  ON public.notice_comments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.notices AS n
      WHERE n.id = notice_comments.notice_id
        AND (n.publication_status = 'published' OR public.is_admin())
    )
  );

COMMENT ON FUNCTION public.handle_new_auth_user() IS
  'Creates a least-privilege pending student profile for each new Supabase Auth user.';
COMMENT ON FUNCTION public.prevent_self_role_status_change() IS
  'Prevents users from changing their own role or account status.';
