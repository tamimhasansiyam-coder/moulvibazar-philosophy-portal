-- 015: Bind the single Super Admin role to the already-confirmed Developer account.
-- This migration refuses to guess if production has zero/multiple/mismatched Super Admins.
-- Apply only after the read-only production preflight and migrations 007-014 compatibility review.

CREATE TABLE IF NOT EXISTS public.super_admin_bootstrap_state (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton = TRUE),
  completed_at TIMESTAMPTZ,
  completed_user_id UUID REFERENCES public.profiles(id)
);

INSERT INTO public.super_admin_bootstrap_state (singleton, completed_at, completed_user_id)
VALUES (TRUE, NULL, NULL)
ON CONFLICT (singleton) DO NOTHING;

ALTER TABLE public.super_admin_bootstrap_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.super_admin_bootstrap_state FROM PUBLIC, anon, authenticated, service_role;

DO $bind_developer$
DECLARE
  super_admin_count INTEGER;
  active_super_admin_id UUID;
  stored_completed_at TIMESTAMPTZ;
  stored_developer_id UUID;
BEGIN
  SELECT count(*)
    INTO super_admin_count
  FROM public.profiles
  WHERE role = 'super_admin';

  SELECT id
    INTO active_super_admin_id
  FROM public.profiles
  WHERE role = 'super_admin'
    AND status = 'active'
  LIMIT 1;

  IF super_admin_count <> 1 OR active_super_admin_id IS NULL THEN
    RAISE EXCEPTION
      'Developer binding aborted: expected exactly one active Super Admin profile; found %.',
      super_admin_count;
  END IF;

  SELECT completed_at, completed_user_id
    INTO stored_completed_at, stored_developer_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Developer binding aborted: bootstrap state row is missing.';
  END IF;

  IF stored_completed_at IS NULL AND stored_developer_id IS NULL THEN
    UPDATE public.super_admin_bootstrap_state
    SET completed_at = now(),
        completed_user_id = active_super_admin_id
    WHERE singleton = TRUE;
  ELSIF stored_completed_at IS NOT NULL
        AND stored_developer_id = active_super_admin_id THEN
    NULL; -- Idempotent re-application for the same verified account.
  ELSE
    RAISE EXCEPTION
      'Developer binding aborted: existing bootstrap state does not match the sole active Super Admin.';
  END IF;
END
$bind_developer$;

-- The binding is immutable after this migration completes. Only the migration's
-- initial bootstrap block above can set it; even service_role cannot rewrite it.
CREATE OR REPLACE FUNCTION public.prevent_super_admin_bootstrap_state_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'The Developer bootstrap binding is immutable.';
  END IF;

  IF OLD.completed_at IS NOT NULL OR OLD.completed_user_id IS NOT NULL THEN
    IF NEW.completed_at IS DISTINCT FROM OLD.completed_at
       OR NEW.completed_user_id IS DISTINCT FROM OLD.completed_user_id
       OR NEW.singleton IS DISTINCT FROM OLD.singleton THEN
      RAISE EXCEPTION 'The Developer bootstrap binding is immutable.';
    END IF;
  ELSE
    IF auth.uid() IS NOT NULL OR COALESCE(auth.role(), '') <> ''
       OR current_user NOT IN ('postgres', 'supabase_admin') THEN
      RAISE EXCEPTION 'Only the trusted database migration owner can initialize the Developer binding.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS super_admin_bootstrap_state_immutable
  ON public.super_admin_bootstrap_state;
CREATE TRIGGER super_admin_bootstrap_state_immutable
BEFORE UPDATE OR DELETE ON public.super_admin_bootstrap_state
FOR EACH ROW
EXECUTE FUNCTION public.prevent_super_admin_bootstrap_state_mutation();

REVOKE ALL ON FUNCTION public.prevent_super_admin_bootstrap_state_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

-- Enforce at most one Super Admin row even if a future write path is added.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_single_super_admin_idx
  ON public.profiles ((role))
  WHERE role = 'super_admin';

CREATE OR REPLACE FUNCTION public.is_designated_developer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.super_admin_bootstrap_state state
    JOIN public.profiles profile
      ON profile.id = state.completed_user_id
    WHERE state.singleton = TRUE
      AND state.completed_at IS NOT NULL
      AND state.completed_user_id = auth.uid()
      AND profile.role = 'super_admin'
      AND profile.status = 'active'
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT public.is_designated_developer();
$function$;

CREATE OR REPLACE FUNCTION public.is_department_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles profile
    WHERE profile.id = auth.uid()
      AND profile.status = 'active'
      AND (
        profile.role = 'department_admin'
        OR (profile.role = 'super_admin' AND public.is_designated_developer())
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT public.is_department_admin();
$function$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT public.is_department_admin();
$function$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT CASE
    WHEN profile.role = 'super_admin' AND NOT public.is_designated_developer()
      THEN NULL
    ELSE profile.role
  END
  FROM public.profiles profile
  WHERE profile.id = auth.uid()
    AND profile.status = 'active'
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.guard_profile_role_and_status_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  developer_id UUID;
BEGIN
  -- Trusted SQL Editor/Auth provisioning may operate without an end-user UID.
  -- Even service_role cannot create a second Super Admin or alter the bound Developer.
  IF auth.uid() IS NULL THEN
    IF COALESCE(auth.role(), '') NOT IN ('', 'service_role', 'supabase_auth_admin') THEN
      RAISE EXCEPTION 'A signed-in client must have a valid Auth user identity to change profile roles or status.';
    END IF;

    IF auth.role() = 'service_role' THEN
      SELECT completed_user_id
        INTO developer_id
      FROM public.super_admin_bootstrap_state
      WHERE singleton = TRUE
        AND completed_at IS NOT NULL;

      IF OLD.id = developer_id
         AND (
           NEW.id IS DISTINCT FROM OLD.id
           OR NEW.role IS DISTINCT FROM 'super_admin'
           OR NEW.status IS DISTINCT FROM 'active'
         ) THEN
        RAISE EXCEPTION 'The designated Developer account cannot be changed or deactivated.';
      END IF;

      IF NEW.role = 'super_admin' AND NEW.id IS DISTINCT FROM developer_id THEN
        RAISE EXCEPTION 'Only the designated Developer account may hold the Super Admin role.';
      END IF;

      IF OLD.role = 'super_admin' AND OLD.id IS DISTINCT FROM developer_id THEN
        RAISE EXCEPTION 'An unauthorized Super Admin profile is blocked.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  SELECT completed_user_id
    INTO developer_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE
    AND completed_at IS NOT NULL;

  IF developer_id IS NULL THEN
    RAISE EXCEPTION 'Super Admin identity is not initialized.';
  END IF;

  -- The designated Developer identity, role and active status are immutable to clients.
  IF OLD.id = developer_id
     AND (
       NEW.id IS DISTINCT FROM OLD.id
       OR NEW.role IS DISTINCT FROM 'super_admin'
       OR NEW.status IS DISTINCT FROM 'active'
     ) THEN
    RAISE EXCEPTION 'The designated Developer account cannot be changed or deactivated.';
  END IF;

  -- No other profile may ever become or remain Super Admin.
  IF NEW.role = 'super_admin' AND NEW.id IS DISTINCT FROM developer_id THEN
    RAISE EXCEPTION 'Only the designated Developer account may hold the Super Admin role.';
  END IF;

  IF OLD.role = 'super_admin' AND OLD.id IS DISTINCT FROM developer_id THEN
    RAISE EXCEPTION 'An unauthorized Super Admin profile is blocked.';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NEW.role = 'department_admin'
       AND (OLD.role <> 'teacher' OR OLD.status <> 'active') THEN
      RAISE EXCEPTION 'Only an existing active teacher account can be appointed Department Admin.';
    END IF;

    IF NEW.role IN ('department_admin', 'super_admin')
       OR OLD.role IN ('department_admin', 'super_admin') THEN
      IF NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Only the designated Developer can change administrator roles.';
      END IF;
    ELSIF NOT public.is_department_admin() THEN
      RAISE EXCEPTION 'Only department administrators can change student or teacher roles.';
    END IF;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.role IN ('department_admin', 'super_admin')
       AND NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'Only the designated Developer can change privileged administrator status.';
    END IF;
    IF NOT public.is_department_admin() THEN
      RAISE EXCEPTION 'Only department administrators can change account status.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS profiles_guard_role_status ON public.profiles;
CREATE TRIGGER profiles_guard_role_status
BEFORE INSERT OR UPDATE OF id, role, status ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.guard_profile_role_and_status_changes();

-- One restrictive policy protects both anonymous and authenticated SELECT paths.
DROP POLICY IF EXISTS "Hide super admin profiles from other authenticated users"
  ON public.profiles;
DROP POLICY IF EXISTS "Hide super admin profiles from all other users"
  ON public.profiles;
CREATE POLICY "Hide super admin profiles from all other users"
  ON public.profiles
  AS RESTRICTIVE
  FOR SELECT
  TO anon, authenticated
  USING (role <> 'super_admin' OR id = auth.uid());

REVOKE ALL ON FUNCTION public.is_designated_developer() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_department_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_role_and_status_changes() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_designated_developer() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_department_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO anon, authenticated;

-- Hide any historical teacher application for the Developer from Department Admins.
ALTER TABLE public.teacher_applications
  ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.teacher_applications
SET is_private = TRUE
WHERE user_id = (
  SELECT completed_user_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE
);

DROP POLICY IF EXISTS "Hide private Developer teacher application" ON public.teacher_applications;
CREATE POLICY "Hide private Developer teacher application"
  ON public.teacher_applications
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (NOT is_private OR user_id = auth.uid());

-- A linked teacher-directory row must also remain invisible to Department Admins.
-- The boolean marker avoids exposing the private Developer UUID through an RPC.
ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION public.guard_private_developer_teacher_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  developer_id UUID;
  developer_email TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    IF COALESCE(auth.role(), '') NOT IN ('', 'service_role', 'supabase_auth_admin') THEN
      RAISE EXCEPTION 'A signed-in client must have a valid Auth user identity to change teacher directory records.';
    END IF;
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  SELECT completed_user_id
    INTO developer_id
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE
    AND completed_at IS NOT NULL;

  SELECT email INTO developer_email
  FROM public.profiles
  WHERE id = developer_id;

  IF TG_OP = 'DELETE' THEN
    IF OLD.is_private OR OLD.profile_id = developer_id
       OR (developer_email IS NOT NULL AND lower(COALESCE(OLD.email, '')) = lower(developer_email)) THEN
      IF auth.uid() IS DISTINCT FROM developer_id THEN
        RAISE EXCEPTION 'The private Developer directory record cannot be changed by other accounts.';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF (NEW.is_private OR NEW.profile_id = developer_id
        OR (developer_email IS NOT NULL AND lower(COALESCE(NEW.email, '')) = lower(developer_email))) THEN
      IF auth.uid() IS DISTINCT FROM developer_id THEN
        RAISE EXCEPTION 'Only the Developer account may create its private directory record.';
      END IF;
      NEW.is_private := TRUE;
      NEW.is_active := FALSE;
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.is_private OR OLD.profile_id = developer_id
     OR (developer_email IS NOT NULL AND lower(COALESCE(OLD.email, '')) = lower(developer_email))
     OR NEW.is_private OR NEW.profile_id = developer_id
     OR (developer_email IS NOT NULL AND lower(COALESCE(NEW.email, '')) = lower(developer_email)) THEN
    IF auth.uid() IS DISTINCT FROM developer_id THEN
      RAISE EXCEPTION 'The private Developer directory record cannot be changed by other accounts.';
    END IF;
    NEW.is_private := TRUE;
    NEW.is_active := FALSE;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS teachers_guard_private_developer_row ON public.teachers;
CREATE TRIGGER teachers_guard_private_developer_row
BEFORE INSERT OR UPDATE OR DELETE ON public.teachers
FOR EACH ROW
EXECUTE FUNCTION public.guard_private_developer_teacher_row();

DROP POLICY IF EXISTS "Hide private Developer teacher directory row" ON public.teachers;
CREATE POLICY "Hide private Developer teacher directory row"
  ON public.teachers
  AS RESTRICTIVE
  FOR SELECT
  TO anon, authenticated
  USING (NOT is_private OR profile_id = auth.uid());

DROP POLICY IF EXISTS "Protect private Developer teacher directory update" ON public.teachers;
CREATE POLICY "Protect private Developer teacher directory update"
  ON public.teachers
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (NOT is_private OR profile_id = auth.uid())
  WITH CHECK (NOT is_private OR profile_id = auth.uid());

DROP POLICY IF EXISTS "Protect private Developer teacher directory delete" ON public.teachers;
CREATE POLICY "Protect private Developer teacher directory delete"
  ON public.teachers
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (NOT is_private OR profile_id = auth.uid());

DROP POLICY IF EXISTS "Protect private Developer teacher directory insert" ON public.teachers;
CREATE POLICY "Protect private Developer teacher directory insert"
  ON public.teachers
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (NOT is_private OR profile_id = auth.uid());

UPDATE public.teachers
SET profile_id = (
      SELECT completed_user_id
      FROM public.super_admin_bootstrap_state
      WHERE singleton = TRUE
    ),
    is_private = TRUE,
    is_active = FALSE
WHERE profile_id = (
    SELECT completed_user_id
    FROM public.super_admin_bootstrap_state
    WHERE singleton = TRUE
  )
  OR lower(COALESCE(email, '')) = lower((
    SELECT profile.email
    FROM public.profiles profile
    JOIN public.super_admin_bootstrap_state state
      ON state.completed_user_id = profile.id
    WHERE state.singleton = TRUE
  ));

REVOKE ALL ON FUNCTION public.guard_private_developer_teacher_row() FROM PUBLIC, anon, authenticated;
