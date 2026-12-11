-- 035: Restore first-run department settings and make session/year planning explicit.
BEGIN;

-- A single department-wide attendance policy is expected by all attendance workflows.
ALTER TABLE public.audit_logs ALTER COLUMN actor_id DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS attendance_settings_singleton_uidx
  ON public.attendance_settings ((true));

ALTER TABLE public.academic_sessions
  ADD COLUMN IF NOT EXISTS available_years SMALLINT[] NOT NULL DEFAULT ARRAY[1,2,3,4]::SMALLINT[],
  ADD COLUMN IF NOT EXISTS start_date DATE,
  ADD COLUMN IF NOT EXISTS end_date DATE,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS is_current BOOLEAN NOT NULL DEFAULT FALSE;

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.academic_sessions'::regclass
      AND conname = 'academic_sessions_available_years_check'
  ) THEN
    ALTER TABLE public.academic_sessions
      ADD CONSTRAINT academic_sessions_available_years_check
      CHECK (
        cardinality(available_years) BETWEEN 1 AND 4
        AND available_years <@ ARRAY[1,2,3,4]::SMALLINT[]
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.academic_sessions'::regclass
      AND conname = 'academic_sessions_date_range_check'
  ) THEN
    ALTER TABLE public.academic_sessions
      ADD CONSTRAINT academic_sessions_date_range_check
      CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.academic_sessions'::regclass
      AND conname = 'academic_sessions_notes_length_check'
  ) THEN
    ALTER TABLE public.academic_sessions
      ADD CONSTRAINT academic_sessions_notes_length_check
      CHECK (notes IS NULL OR length(notes) <= 1000);
  END IF;
END
$constraints$;

CREATE UNIQUE INDEX IF NOT EXISTS academic_sessions_single_current_uidx
  ON public.academic_sessions ((is_current))
  WHERE is_active = TRUE AND is_current = TRUE;

-- Restore safe defaults on a freshly reset database. Existing administrator edits are never overwritten.
INSERT INTO public.attendance_settings (
  late_credit_weight, min_attendance_threshold, department_name,
  head_of_department, contact_email, contact_phone
)
SELECT 0.50, 75, 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ',
       'বিভাগীয় প্রধান', NULL, NULL
WHERE NOT EXISTS (SELECT 1 FROM public.attendance_settings);

INSERT INTO public.site_public_info (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Safe self-healing for a missing settings row. Only active Department Admins and the
-- designated Super Admin can invoke this SECURITY DEFINER function.
CREATE OR REPLACE FUNCTION public.ensure_department_settings()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  actor_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'A signed-in administrator is required.';
  END IF;

  SELECT p.role INTO actor_role
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.status = 'active';

  IF actor_role NOT IN ('department_admin', 'super_admin') OR actor_role IS NULL THEN
    RAISE EXCEPTION 'Only an active department administrator can initialize department settings.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('moulvibazar-philosophy-department-settings'));

  INSERT INTO public.attendance_settings (
    late_credit_weight, min_attendance_threshold, department_name,
    head_of_department, contact_email, contact_phone
  )
  SELECT 0.50, 75, 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ',
         'বিভাগীয় প্রধান', NULL, NULL
  WHERE NOT EXISTS (SELECT 1 FROM public.attendance_settings);

  INSERT INTO public.site_public_info (id)
  VALUES (1)
  ON CONFLICT (id) DO NOTHING;

  RETURN TRUE;
END;
$function$;

REVOKE ALL ON FUNCTION public.ensure_department_settings() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ensure_department_settings() TO authenticated;

-- Versioned RPC avoids ambiguous PostgREST overload resolution with the legacy 3-argument function.
CREATE OR REPLACE FUNCTION public.manage_academic_session_v2(
  p_action TEXT,
  p_session_id UUID DEFAULT NULL,
  p_session_name TEXT DEFAULT NULL,
  p_available_years SMALLINT[] DEFAULT ARRAY[1,2,3,4]::SMALLINT[],
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_is_current BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  actor_role TEXT;
  saved_id UUID;
  old_name TEXT;
  clean_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'A signed-in account is required.'; END IF;

  SELECT role INTO actor_role
  FROM public.profiles
  WHERE id = auth.uid() AND status = 'active';

  IF actor_role IS NULL OR actor_role NOT IN ('department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'Only active department administrators can manage sessions.';
  END IF;

  IF p_action = 'save' THEN
    clean_name := NULLIF(trim(p_session_name), '');
    IF clean_name IS NULL OR length(clean_name) < 4 OR length(clean_name) > 40 THEN
      RAISE EXCEPTION 'Enter a valid academic session, e.g. 2023-2024.';
    END IF;
    IF p_available_years IS NULL OR cardinality(p_available_years) NOT BETWEEN 1 AND 4
       OR NOT (p_available_years <@ ARRAY[1,2,3,4]::SMALLINT[])
       OR cardinality(p_available_years) <> (
         SELECT count(DISTINCT year_value)::INTEGER FROM unnest(p_available_years) AS years(year_value)
       ) THEN
      RAISE EXCEPTION 'Select one or more unique valid years from 1st to 4th year.';
    END IF;
    IF p_start_date IS NOT NULL AND p_end_date IS NOT NULL AND p_start_date > p_end_date THEN
      RAISE EXCEPTION 'The session end date cannot be earlier than its start date.';
    END IF;
    IF length(COALESCE(p_notes, '')) > 1000 THEN
      RAISE EXCEPTION 'Session notes cannot exceed 1000 characters.';
    END IF;

    IF COALESCE(p_is_current, FALSE) THEN
      UPDATE public.academic_sessions
      SET is_current = FALSE, updated_at = now()
      WHERE is_active = TRUE AND is_current = TRUE
        AND id IS DISTINCT FROM p_session_id;
    END IF;

    IF p_session_id IS NULL THEN
      INSERT INTO public.academic_sessions (
        session_name, available_years, start_date, end_date, notes, is_current
      )
      VALUES (
        clean_name, p_available_years, p_start_date, p_end_date,
        NULLIF(trim(COALESCE(p_notes, '')), ''), COALESCE(p_is_current, FALSE)
      )
      RETURNING id INTO saved_id;
    ELSE
      SELECT session_name INTO old_name
      FROM public.academic_sessions WHERE id = p_session_id FOR UPDATE;
      IF old_name IS NULL THEN RAISE EXCEPTION 'Session not found.'; END IF;

      IF EXISTS (
        SELECT 1 FROM public.course_offerings co
        WHERE co.academic_session_id = p_session_id
          AND NOT (co.year = ANY(p_available_years))
      ) OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.session = old_name
          AND COALESCE(CASE p.semester
            WHEN '১ম বর্ষ' THEN 1 WHEN '২য় বর্ষ' THEN 2
            WHEN '৩য় বর্ষ' THEN 3 WHEN '৪র্থ বর্ষ' THEN 4
            ELSE NULL
          END, 0) <> ALL(p_available_years)
      ) THEN
        RAISE EXCEPTION 'A year with existing students or course offerings cannot be removed from this session. Archive or move its records first.';
      END IF;

      UPDATE public.academic_sessions
      SET session_name = clean_name,
          available_years = p_available_years,
          start_date = p_start_date,
          end_date = p_end_date,
          notes = NULLIF(trim(COALESCE(p_notes, '')), ''),
          is_current = COALESCE(p_is_current, FALSE),
          updated_at = now()
      WHERE id = p_session_id
      RETURNING id INTO saved_id;

      IF old_name IS DISTINCT FROM clean_name THEN
        UPDATE public.profiles
        SET session = clean_name, updated_at = now()
        WHERE session = old_name;
      END IF;
    END IF;
  ELSIF p_action = 'archive' THEN
    UPDATE public.academic_sessions
    SET is_active = FALSE, is_current = FALSE, updated_at = now()
    WHERE id = p_session_id RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN RAISE EXCEPTION 'Session not found.'; END IF;
  ELSIF p_action = 'restore' THEN
    UPDATE public.academic_sessions
    SET is_active = TRUE, is_current = FALSE, updated_at = now()
    WHERE id = p_session_id RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN RAISE EXCEPTION 'Session not found.'; END IF;
  ELSIF p_action = 'delete' THEN
    SELECT session_name INTO old_name
    FROM public.academic_sessions WHERE id = p_session_id FOR UPDATE;
    IF old_name IS NULL THEN RAISE EXCEPTION 'Session not found.'; END IF;

    IF EXISTS (SELECT 1 FROM public.profiles WHERE session = old_name)
       OR EXISTS (SELECT 1 FROM public.course_offerings WHERE academic_session_id = p_session_id) THEN
      RAISE EXCEPTION 'This session is linked to student or course records. Archive it instead; history is preserved.';
    END IF;

    DELETE FROM public.academic_sessions WHERE id = p_session_id;
    saved_id := p_session_id;
  ELSE
    RAISE EXCEPTION 'Unsupported session action.';
  END IF;

  INSERT INTO public.audit_logs(actor_id, actor_name, action, resource_type, resource_id, details)
  SELECT
    CASE WHEN actor_role = 'super_admin' THEN NULL ELSE auth.uid() END,
    CASE WHEN actor_role = 'super_admin' THEN 'System Administrator' ELSE p.full_name END,
    p_action, 'academic_session', saved_id::text,
    jsonb_build_object(
      'session_name', COALESCE(clean_name, old_name),
      'available_years', p_available_years,
      'is_current', COALESCE(p_is_current, FALSE)
    )::text
  FROM public.profiles p
  WHERE p.id = auth.uid();

  RETURN saved_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.manage_academic_session_v2(TEXT, UUID, TEXT, SMALLINT[], DATE, DATE, TEXT, BOOLEAN)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_academic_session_v2(TEXT, UUID, TEXT, SMALLINT[], DATE, DATE, TEXT, BOOLEAN)
  TO authenticated;

-- Course offerings may only use a year enabled on their parent session.
CREATE OR REPLACE FUNCTION public.validate_course_offering_session_year()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  session_active BOOLEAN;
  session_years SMALLINT[];
BEGIN
  SELECT is_active, available_years
  INTO session_active, session_years
  FROM public.academic_sessions
  WHERE id = NEW.academic_session_id;

  IF session_active IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Select an active academic session.';
  END IF;

  IF NOT (NEW.year = ANY(session_years)) THEN
    RAISE EXCEPTION 'The selected year is not enabled for this academic session.';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS course_offerings_validate_session_year ON public.course_offerings;
CREATE TRIGGER course_offerings_validate_session_year
BEFORE INSERT OR UPDATE OF academic_session_id, year
ON public.course_offerings
FOR EACH ROW
EXECUTE FUNCTION public.validate_course_offering_session_year();

-- Validate student session/year on the trusted Auth trigger, not only in the browser form.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  user_full_name TEXT;
  user_email TEXT;
  user_phone TEXT;
  account_type TEXT;
  teacher_designation TEXT;
  teacher_qualification TEXT;
  student_year SMALLINT;
  requested_session TEXT;
BEGIN
  user_email := NULLIF(NEW.email, '');
  user_phone := COALESCE(NULLIF(NEW.phone, ''), NULLIF(NEW.raw_user_meta_data->>'phone', ''));
  user_full_name := NULLIF(NEW.raw_user_meta_data->>'full_name', '');
  account_type := COALESCE(NULLIF(NEW.raw_user_meta_data->>'account_type', ''), 'student');

  IF account_type NOT IN ('student', 'teacher') THEN
    RAISE EXCEPTION 'Unsupported account type.';
  END IF;
  IF user_full_name IS NULL OR user_email IS NULL THEN
    RAISE EXCEPTION 'Full name and email are required for registration.';
  END IF;

  IF account_type = 'student' THEN
    requested_session := NULLIF(trim(NEW.raw_user_meta_data->>'session'), '');
    student_year := CASE NULLIF(trim(NEW.raw_user_meta_data->>'semester'), '')
      WHEN '১ম বর্ষ' THEN 1 WHEN '২য় বর্ষ' THEN 2
      WHEN '৩য় বর্ষ' THEN 3 WHEN '৪র্থ বর্ষ' THEN 4
      ELSE NULL
    END;

    IF NULLIF(NEW.raw_user_meta_data->>'roll_number', '') IS NULL
       OR NULLIF(NEW.raw_user_meta_data->>'reg_number', '') IS NULL
       OR requested_session IS NULL
       OR NULLIF(NEW.raw_user_meta_data->>'batch', '') IS NULL
       OR student_year IS NULL
       OR user_phone IS NULL
       OR NULLIF(NEW.raw_user_meta_data->>'guardian_phone', '') IS NULL THEN
      RAISE EXCEPTION 'Required student academic and contact information is missing or invalid.';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.academic_sessions s
      WHERE s.session_name = requested_session
        AND s.is_active = TRUE
        AND student_year = ANY(s.available_years)
    ) THEN
      RAISE EXCEPTION 'The selected session does not currently accept registrations for this year.';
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
    CASE WHEN account_type = 'student' THEN requested_session ELSE NULL END,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'batch', '') ELSE NULL END,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'semester', '') ELSE NULL END,
    'দর্শন বিভাগ', user_email, user_phone,
    CASE WHEN account_type = 'student' THEN NULLIF(NEW.raw_user_meta_data->>'guardian_phone', '') ELSE NULL END,
    account_type, 'pending'
  );

  IF account_type = 'teacher' THEN
    INSERT INTO public.teacher_applications (
      user_id, designation, academic_qualification, phone
    )
    VALUES (NEW.id, teacher_designation, teacher_qualification, user_phone);
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';


-- Course catalog, session, and offering configuration is department-admin-only.
-- This trigger also protects SECURITY DEFINER RPCs, which otherwise bypass table RLS.
CREATE OR REPLACE FUNCTION public.guard_department_academic_configuration_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, auth
AS $guard$
BEGIN
  IF NOT public.is_department_admin() THEN
    RAISE EXCEPTION 'Only the department head can change courses, sessions, or course offerings.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$guard$;

DROP TRIGGER IF EXISTS guard_courses_department_admin ON public.courses;
CREATE TRIGGER guard_courses_department_admin
BEFORE INSERT OR UPDATE OR DELETE ON public.courses
FOR EACH ROW EXECUTE FUNCTION public.guard_department_academic_configuration_write();

DROP TRIGGER IF EXISTS guard_academic_sessions_department_admin ON public.academic_sessions;
CREATE TRIGGER guard_academic_sessions_department_admin
BEFORE INSERT OR UPDATE OR DELETE ON public.academic_sessions
FOR EACH ROW EXECUTE FUNCTION public.guard_department_academic_configuration_write();

DROP TRIGGER IF EXISTS guard_course_offerings_department_admin ON public.course_offerings;
CREATE TRIGGER guard_course_offerings_department_admin
BEFORE INSERT OR UPDATE OR DELETE ON public.course_offerings
FOR EACH ROW EXECUTE FUNCTION public.guard_department_academic_configuration_write();

-- Migration 033 splits staff course writes into permissive INSERT/UPDATE/DELETE
-- policies. Remove all three before installing the final Department Admin-only
-- policy; otherwise PostgreSQL OR-combines them and teachers retain write access.
DROP POLICY IF EXISTS "Active staff can manage courses" ON public.courses;
DROP POLICY IF EXISTS "Active staff can insert courses" ON public.courses;
DROP POLICY IF EXISTS "Active staff can update courses" ON public.courses;
DROP POLICY IF EXISTS "Active staff can delete courses" ON public.courses;
DROP POLICY IF EXISTS "Department admins manage courses" ON public.courses;
CREATE POLICY "Department admins manage courses"
ON public.courses
FOR ALL
TO authenticated
USING (public.is_department_admin())
WITH CHECK (public.is_department_admin());



-- RLS policies are permissive (OR-combined), so each overlapping policy must
-- independently preserve the private Super Admin boundary.
-- Migration 030 creates a separate permissive SELECT policy. Remove it so the
-- final private-Super-Admin rule is expressed by exactly one policy.
DROP POLICY IF EXISTS "Users read own profile or admins read all" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile and active staff read ordinary profiles" ON public.profiles;
CREATE POLICY "Users read own profile or admins read non-super-admin profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  (SELECT auth.uid()) = id
  OR ((SELECT public.is_active_admin()) AND role <> 'super_admin')
  -- Teachers need student profile fields to validate and record attendance
  -- across all courses, including cover classes for absent colleagues.
  OR (
    (SELECT public.current_user_role()) = 'teacher'
    AND role = 'student'
  )
);

DROP POLICY IF EXISTS "Applicants and admins can view teacher applications" ON public.teacher_applications;
DROP POLICY IF EXISTS "Hide private Developer teacher application" ON public.teacher_applications;
CREATE POLICY "Applicants and admins view non-private teacher applications"
ON public.teacher_applications
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR ((SELECT public.is_admin()) AND NOT is_private)
  OR (SELECT public.is_super_admin())
);

-- Migration 033 replaces the old ALL policy with three permissive write policies.
-- Drop those split policies too, or they OR-bypass the private-row condition below.
DROP POLICY IF EXISTS "Admins manage teachers" ON public.teachers;
DROP POLICY IF EXISTS "Admins can insert teachers" ON public.teachers;
DROP POLICY IF EXISTS "Admins can update teachers" ON public.teachers;
DROP POLICY IF EXISTS "Admins can delete teachers" ON public.teachers;
CREATE POLICY "Department admins manage non-private teachers and developer manages all"
ON public.teachers
FOR ALL
TO authenticated
USING (
  public.is_super_admin()
  OR (public.is_department_admin() AND NOT is_private)
)
WITH CHECK (
  public.is_super_admin()
  OR (public.is_department_admin() AND NOT is_private)
);

-- Migration 033 introduced separate public/authenticated read policies. Both
-- expose private active rows unless removed before the final non-private policy.
DROP POLICY IF EXISTS "Public can view active teachers" ON public.teachers;
DROP POLICY IF EXISTS "Anon can view active teachers" ON public.teachers;
DROP POLICY IF EXISTS "Authenticated users can view active teachers or all as admins" ON public.teachers;
DROP POLICY IF EXISTS "Hide private Developer teacher directory row" ON public.teachers;
CREATE POLICY "Public can view active non-private teachers"
ON public.teachers
FOR SELECT
TO anon, authenticated
USING (
  (is_active = TRUE AND NOT is_private)
  OR public.is_super_admin()
);

DROP POLICY IF EXISTS "Protect private Developer teacher directory delete" ON public.teachers;
CREATE POLICY "Department admins delete non-private teachers and developer manages all"
ON public.teachers
FOR DELETE
TO authenticated
USING (
  public.is_super_admin()
  OR (public.is_department_admin() AND NOT is_private)
);

DROP POLICY IF EXISTS "Protect private Developer teacher directory insert" ON public.teachers;
CREATE POLICY "Department admins insert non-private teachers and developer manages all"
ON public.teachers
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_super_admin()
  OR (public.is_department_admin() AND NOT is_private)
);

DROP POLICY IF EXISTS "Protect private Developer teacher directory update" ON public.teachers;
CREATE POLICY "Department admins update non-private teachers and developer manages all"
ON public.teachers
FOR UPDATE
TO authenticated
USING (
  public.is_super_admin()
  OR (public.is_department_admin() AND NOT is_private)
)
WITH CHECK (
  public.is_super_admin()
  OR (public.is_department_admin() AND NOT is_private)
);


-- Normalize both the legacy policies from migration 002 and the split
-- role-specific policies from migration 033. Keep one SELECT policy per role
-- so authenticated users do not receive overlapping permissive grants.
DROP POLICY IF EXISTS "Anyone can view published routines" ON public.class_routines;
DROP POLICY IF EXISTS "Anon can view published routines" ON public.class_routines;
DROP POLICY IF EXISTS "Authenticated users can view published routines or all as admins" ON public.class_routines;
CREATE POLICY "Anon can view published routines"
ON public.class_routines
FOR SELECT TO anon
USING (is_published = TRUE);
CREATE POLICY "Authenticated users can view published routines"
ON public.class_routines
FOR SELECT TO authenticated
USING (is_published = TRUE OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Public can view published notices" ON public.notices;
DROP POLICY IF EXISTS "Anon can view published notices" ON public.notices;
DROP POLICY IF EXISTS "Authenticated users can view published notices or all as admins" ON public.notices;
CREATE POLICY "Anon can view published notices"
ON public.notices
FOR SELECT TO anon
USING (publication_status = 'published');
CREATE POLICY "Authenticated users can view published notices"
ON public.notices
FOR SELECT TO authenticated
USING (publication_status = 'published' OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Anyone can view published study materials" ON public.study_materials;
DROP POLICY IF EXISTS "Anon can view published study materials" ON public.study_materials;
DROP POLICY IF EXISTS "Authenticated users can view published materials or all as admins" ON public.study_materials;
CREATE POLICY "Anon can view published study materials"
ON public.study_materials
FOR SELECT TO anon
USING (is_published = TRUE);
CREATE POLICY "Authenticated users can view published study materials"
ON public.study_materials
FOR SELECT TO authenticated
USING (is_published = TRUE OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Public can read comments on published notices" ON public.notice_comments;
DROP POLICY IF EXISTS "Admins can read all notice comments" ON public.notice_comments;
CREATE POLICY "Anon can read comments on published notices"
ON public.notice_comments
FOR SELECT TO anon
USING (
  EXISTS (
    SELECT 1 FROM public.notices n
    WHERE n.id = notice_comments.notice_id
      AND n.publication_status = 'published'
  )
);
CREATE POLICY "Authenticated users can read accessible notice comments"
ON public.notice_comments
FOR SELECT TO authenticated
USING (
  (SELECT public.is_admin())
  OR EXISTS (
    SELECT 1 FROM public.notices n
    WHERE n.id = notice_comments.notice_id
      AND n.publication_status = 'published'
  )
);

-- Super Admin access to all teacher rows comes from the authenticated ALL policy.
-- The public policy therefore needs no privileged helper call.
DROP POLICY IF EXISTS "Public can view active non-private teachers" ON public.teachers;
CREATE POLICY "Public can view active non-private teachers"
ON public.teachers
FOR SELECT
TO anon, authenticated
USING (is_active = TRUE AND NOT is_private);

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;




-- Teachers may update only a small allowlist of public operational details.
-- SECURITY DEFINER avoids granting table-wide UPDATE privileges to teacher accounts.
CREATE OR REPLACE FUNCTION public.update_teacher_general_settings(p_updates JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  actor_role TEXT;
  saved_row public.site_public_info%ROWTYPE;
  field_name TEXT;
  field_value TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required.';
  END IF;

  SELECT role INTO actor_role
  FROM public.profiles
  WHERE id = auth.uid() AND status = 'active';

  IF actor_role IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION 'Only active teachers can update general department settings.';
  END IF;

  IF p_updates IS NULL OR jsonb_typeof(p_updates) <> 'object'
     OR p_updates = '{}'::jsonb THEN
    RAISE EXCEPTION 'Provide at least one general setting to update.';
  END IF;

  FOR field_name IN SELECT jsonb_object_keys(p_updates)
  LOOP
    IF field_name NOT IN (
      'contact_address', 'office_phone', 'public_email',
      'office_hours', 'help_label', 'help_url'
    ) THEN
      RAISE EXCEPTION 'This field is not available to teacher accounts: %', field_name;
    END IF;

    IF jsonb_typeof(p_updates -> field_name) <> 'string' THEN
      RAISE EXCEPTION 'General setting values must be text.';
    END IF;

    field_value := p_updates ->> field_name;
    IF length(field_value) > (CASE field_name
      WHEN 'public_email' THEN 254
      WHEN 'help_url' THEN 500
      WHEN 'office_phone' THEN 80
      WHEN 'help_label' THEN 80
      ELSE 300
    END) THEN
      RAISE EXCEPTION 'The value for % is too long.', field_name;
    END IF;
  END LOOP;

  IF p_updates ? 'help_url'
     AND NULLIF(trim(p_updates ->> 'help_url'), '') IS NOT NULL
     AND (p_updates ->> 'help_url') !~* '^https://[^[:space:]]+$' THEN
    RAISE EXCEPTION 'Help URL must use HTTPS.';
  END IF;

  IF p_updates ? 'public_email'
     AND NULLIF(trim(p_updates ->> 'public_email'), '') IS NOT NULL
     AND (p_updates ->> 'public_email') !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' THEN
    RAISE EXCEPTION 'Enter a valid public email address.';
  END IF;

  UPDATE public.site_public_info
  SET contact_address = CASE WHEN p_updates ? 'contact_address' THEN trim(p_updates ->> 'contact_address') ELSE contact_address END,
      office_phone = CASE WHEN p_updates ? 'office_phone' THEN trim(p_updates ->> 'office_phone') ELSE office_phone END,
      public_email = CASE WHEN p_updates ? 'public_email' THEN trim(p_updates ->> 'public_email') ELSE public_email END,
      office_hours = CASE WHEN p_updates ? 'office_hours' THEN trim(p_updates ->> 'office_hours') ELSE office_hours END,
      help_label = CASE WHEN p_updates ? 'help_label' THEN trim(p_updates ->> 'help_label') ELSE help_label END,
      help_url = CASE WHEN p_updates ? 'help_url' THEN trim(p_updates ->> 'help_url') ELSE help_url END,
      updated_by = auth.uid(),
      updated_at = now()
  WHERE id = 1
  RETURNING * INTO saved_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Public department settings record was not found.';
  END IF;

  INSERT INTO public.audit_logs(actor_id, actor_name, action, resource_type, resource_id, details)
  SELECT auth.uid(), p.full_name, 'update_general_settings', 'site_public_info', '1',
         jsonb_build_object('updated_fields', (SELECT jsonb_agg(key) FROM jsonb_object_keys(p_updates) AS keys(key)))::text
  FROM public.profiles p
  WHERE p.id = auth.uid();

  RETURN to_jsonb(saved_row);
END;
$function$;

REVOKE ALL ON FUNCTION public.update_teacher_general_settings(JSONB)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_teacher_general_settings(JSONB)
  TO authenticated;


-- Harden trigger-only functions: they are invoked by PostgreSQL triggers, never by
-- browser/API callers. Removing client EXECUTE privileges also closes direct RPC
-- exposure where PostgREST would otherwise expose a public-schema function.
REVOKE ALL ON FUNCTION public.broadcast_public_portal_stats_change()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_academic_catalog_parent_delete()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_chat_message_update()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_department_academic_configuration_write()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_course_offering_identity_update()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_private_developer_teacher_row()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_profile_role_and_status_changes()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.prevent_super_admin_bootstrap_state_mutation()
  FROM PUBLIC, anon, authenticated, service_role;
-- These legacy trigger helpers exist in the live Production schema but are not
-- created by the clean-install migration chain. Revoke API execution when present,
-- while keeping fresh local installs replayable.
DO $optional_legacy_revokes$
BEGIN
  IF to_regprocedure('public.prevent_self_role_escalation()') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.prevent_self_role_escalation() FROM PUBLIC, anon, authenticated, service_role';
  END IF;
  IF to_regprocedure('public.protect_profile_privileges()') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.protect_profile_privileges() FROM PUBLIC, anon, authenticated, service_role';
  END IF;
END;
$optional_legacy_revokes$;
REVOKE ALL ON FUNCTION public.set_academic_content_author()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_chat_academic_author_metadata()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_notice_comment_author_metadata()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.sync_approved_teacher_application()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.sync_auth_user_email_to_profile()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.validate_academic_course_offering()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.validate_course_offering_session_year()
  FROM PUBLIC, anon, authenticated, service_role;

-- These authorization helpers are only needed by authenticated policies.
REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_active_admin() FROM anon;

-- The chat update trigger uses only qualified auth and built-in functions.
ALTER FUNCTION public.guard_chat_message_update()
  SET search_path = pg_catalog, auth;

COMMIT;
