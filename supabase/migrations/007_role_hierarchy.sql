-- Four-level role hierarchy for the Philosophy Department Portal.
-- Existing admin accounts are retained as department_admin; no account is made super_admin.
-- Apply only to the security-auth-migration branch's Supabase project after review.

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

UPDATE public.profiles
SET role = 'department_admin'
WHERE role = 'admin';

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('student', 'teacher', 'department_admin', 'super_admin'));

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid()
    AND status = 'active'
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'super_admin'
      AND status = 'active'
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_department_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('department_admin', 'super_admin')
      AND status = 'active'
  );
$function$;

-- Preserve compatibility with existing policies while narrowing the meaning
-- of "admin" to active department administrators and super administrators.
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.is_department_admin();
$function$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.is_department_admin();
$function$;

CREATE OR REPLACE FUNCTION public.is_active_teacher_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('teacher', 'department_admin', 'super_admin')
      AND status = 'active'
  );
$function$;

-- Enforce role/status changes at the database layer. UI checks alone are not security.
CREATE OR REPLACE FUNCTION public.guard_profile_role_and_status_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- SQL Editor / trusted server-side provisioning has no end-user auth.uid().
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    -- A Department Admin must first be an approved Teacher account.
    IF NEW.role = 'department_admin' AND (OLD.role <> 'teacher' OR OLD.status <> 'active') THEN
      RAISE EXCEPTION 'Only an existing teacher account can be appointed Department Admin';
    END IF;

    -- Ordinary users must never promote themselves or alter privileged roles.
    -- Department Admins may manage only ordinary student/teacher roles.
    IF NEW.role IN ('department_admin', 'super_admin')
       OR OLD.role IN ('department_admin', 'super_admin') THEN
      IF NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Only a Super Admin can appoint or modify administrator roles';
      END IF;
    ELSIF NOT public.is_department_admin() THEN
      RAISE EXCEPTION 'Only department administrators can change student or teacher roles';
    END IF;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.role IN ('department_admin', 'super_admin') AND NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'Only a Super Admin can change a privileged administrator status';
    END IF;
    IF NOT public.is_department_admin() THEN
      RAISE EXCEPTION 'Only department administrators can change account status';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS profiles_guard_role_status ON public.profiles;
CREATE TRIGGER profiles_guard_role_status
BEFORE UPDATE OF role, status ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.guard_profile_role_and_status_changes();

-- SECURITY DEFINER helpers must not inherit PUBLIC execution by default.
REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_department_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_active_teacher_or_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_role_and_status_changes() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.current_user_role() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_department_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_teacher_or_admin() TO authenticated;
