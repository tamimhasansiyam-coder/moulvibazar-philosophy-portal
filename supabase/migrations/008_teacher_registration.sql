-- Teacher self-registration with a pending application.
-- Existing accounts are unaffected; missing account_type metadata defaults to student.

CREATE TABLE IF NOT EXISTS public.teacher_applications (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  designation TEXT NOT NULL CHECK (length(trim(designation)) > 0),
  academic_qualification TEXT NOT NULL CHECK (length(trim(academic_qualification)) > 0),
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id)
);

-- A student account cannot be converted into a teacher by changing a role field.
-- The account must first submit a Teacher Registration application.
CREATE OR REPLACE FUNCTION public.guard_profile_role_and_status_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NEW.role = 'teacher' AND OLD.role = 'student'
       AND NOT EXISTS (
         SELECT 1 FROM public.teacher_applications
         WHERE user_id = NEW.id AND status = 'pending'
       ) THEN
      RAISE EXCEPTION 'A student must submit a teacher application before becoming a teacher';
    END IF;

    IF NEW.role = 'department_admin'
       AND (OLD.role <> 'teacher' OR OLD.status <> 'active') THEN
      RAISE EXCEPTION 'Only an active teacher can be appointed Department Admin';
    END IF;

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

ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS teachers_profile_id_unique
  ON public.teachers(profile_id)
  WHERE profile_id IS NOT NULL;

ALTER TABLE public.teacher_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Applicants and admins can view teacher applications"
  ON public.teacher_applications;
CREATE POLICY "Applicants and admins can view teacher applications"
  ON public.teacher_applications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- Do not allow clients to create, alter, or approve applications directly.
-- The SECURITY DEFINER Auth/profile triggers perform the trusted writes.
REVOKE ALL ON TABLE public.teacher_applications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.teacher_applications TO authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  user_full_name TEXT;
  user_email TEXT;
  user_phone TEXT;
  account_type TEXT;
  teacher_designation TEXT;
  teacher_qualification TEXT;
BEGIN
  user_email := NULLIF(NEW.email, '');
  user_phone := COALESCE(
    NULLIF(NEW.phone, ''),
    NULLIF(NEW.raw_user_meta_data->>'phone', '')
  );
  user_full_name := NULLIF(NEW.raw_user_meta_data->>'full_name', '');
  account_type := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'account_type', ''),
    'student'
  );

  IF account_type NOT IN ('student', 'teacher') THEN
    RAISE EXCEPTION 'Unsupported account type.';
  END IF;

  IF user_full_name IS NULL THEN
    RAISE EXCEPTION 'Full name is required for registration.';
  END IF;

  IF user_email IS NULL THEN
    RAISE EXCEPTION 'Email is required for registration.';
  END IF;

  IF account_type = 'student' THEN
    IF NULLIF(NEW.raw_user_meta_data->>'roll_number', '') IS NULL
       OR NULLIF(NEW.raw_user_meta_data->>'reg_number', '') IS NULL
       OR NULLIF(NEW.raw_user_meta_data->>'session', '') IS NULL
       OR NULLIF(NEW.raw_user_meta_data->>'batch', '') IS NULL
       OR NULLIF(NEW.raw_user_meta_data->>'semester', '') IS NULL
       OR user_phone IS NULL
       OR NULLIF(NEW.raw_user_meta_data->>'guardian_phone', '') IS NULL THEN
      RAISE EXCEPTION 'Required student academic and contact information is missing.';
    END IF;
  ELSE
    teacher_designation := NULLIF(NEW.raw_user_meta_data->>'designation', '');
    teacher_qualification := NULLIF(NEW.raw_user_meta_data->>'academic_qualification', '');
    IF teacher_designation IS NULL OR teacher_qualification IS NULL OR user_phone IS NULL THEN
      RAISE EXCEPTION 'Teacher designation, qualification and phone are required.';
    END IF;
  END IF;

  INSERT INTO public.profiles (
    id, full_name, roll_number, reg_number, session, batch, semester,
    department, email, phone, guardian_phone, role, status
  )
  VALUES (
    NEW.id,
    user_full_name,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'roll_number', '') ELSE NULL END,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'reg_number', '') ELSE NULL END,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'session', '') ELSE NULL END,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'batch', '') ELSE NULL END,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'semester', '') ELSE NULL END,
    'দর্শন বিভাগ',
    user_email,
    user_phone,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'guardian_phone', '') ELSE NULL END,
    account_type,
    'pending'
  );

  IF account_type = 'teacher' THEN
    INSERT INTO public.teacher_applications (
      user_id, designation, academic_qualification, phone
    )
    VALUES (
      NEW.id, teacher_designation, teacher_qualification, user_phone
    );
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_approved_teacher_application()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  application_row public.teacher_applications%ROWTYPE;
BEGIN
  IF NEW.role = 'teacher' AND NEW.status = 'active'
     AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.role IS DISTINCT FROM NEW.role) THEN
    SELECT * INTO application_row
    FROM public.teacher_applications
    WHERE user_id = NEW.id AND status = 'pending';

    IF FOUND THEN
      UPDATE public.teacher_applications
      SET status = 'approved',
          reviewed_at = now(),
          reviewed_by = auth.uid()
      WHERE user_id = NEW.id;

      INSERT INTO public.teachers (
        profile_id, full_name, designation, academic_qualification,
        email, phone, is_active
      )
      VALUES (
        NEW.id, NEW.full_name, application_row.designation,
        application_row.academic_qualification, NEW.email,
        application_row.phone, TRUE
      )
      ON CONFLICT (profile_id) WHERE profile_id IS NOT NULL
      DO UPDATE SET
        full_name = EXCLUDED.full_name,
        designation = EXCLUDED.designation,
        academic_qualification = EXCLUDED.academic_qualification,
        email = EXCLUDED.email,
        phone = EXCLUDED.phone,
        is_active = TRUE,
        updated_at = now();
    END IF;
  ELSIF NEW.status = 'inactive' AND OLD.status = 'pending' THEN
    UPDATE public.teacher_applications
    SET status = 'rejected',
        reviewed_at = now(),
        reviewed_by = auth.uid()
    WHERE user_id = NEW.id AND status = 'pending';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS profiles_sync_teacher_application ON public.profiles;
CREATE TRIGGER profiles_sync_teacher_application
AFTER UPDATE OF role, status ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.sync_approved_teacher_application();

-- These trigger-only SECURITY DEFINER functions are not client RPC endpoints.
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_approved_teacher_application() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_auth_user() TO supabase_auth_admin;

-- Fresh installations must attach the signup handler to auth.users.
-- Production may already have this trigger from prior manual provisioning;
-- replacing the same trigger name keeps the migration idempotent.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_auth_user();

