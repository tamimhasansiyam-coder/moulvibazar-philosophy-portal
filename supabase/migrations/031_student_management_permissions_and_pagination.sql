-- Allow active teachers to manage student records only through scoped RPCs,
-- while keeping direct profile-table access and privileged account changes protected.
-- Add a bounded, server-side student page with attendance aggregates so the UI
-- never downloads the entire attendance history for every student.

BEGIN;

DROP POLICY IF EXISTS "Users update own profile or authorized admins update ordinary a"
  ON public.profiles;

CREATE POLICY "Users update own profile and admins update ordinary profiles"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_super_admin())
    OR (
      (SELECT public.is_department_admin())
      AND role <> ALL (ARRAY['department_admin'::text, 'super_admin'::text])
    )
  )
  WITH CHECK (
    id = (SELECT auth.uid())
    OR (SELECT public.is_super_admin())
    OR (
      (SELECT public.is_department_admin())
      AND role <> ALL (ARRAY['department_admin'::text, 'super_admin'::text])
    )
  );

CREATE OR REPLACE FUNCTION public.guard_profile_role_and_status_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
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

    -- Teachers may activate/deactivate student accounts only. Department
    -- administrators and the designated Developer retain their existing scope.
    IF NOT COALESCE(public.is_department_admin(), FALSE)
       AND NOT COALESCE(
         public.current_user_role() = 'teacher'
         AND OLD.role = 'student'
         AND NEW.role = 'student',
         FALSE
       ) THEN
      RAISE EXCEPTION 'Only authorized department staff can change account status.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- Teacher scope is derived from assigned class routines: the student's academic
-- session and year must match a course offering linked to a routine whose teacher
-- directory row maps to auth.uid(). Legacy routines without an offering fail closed.
-- Teachers and administrators update students through this narrowly scoped
-- SECURITY DEFINER RPC. Teachers do not receive direct SELECT/UPDATE access to
-- other profiles, and this function never accepts email, address, role, or department.
CREATE OR REPLACE FUNCTION public.get_attendance_student_roster(
  p_limit INTEGER DEFAULT 500,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  roll_number TEXT,
  reg_number TEXT,
  session TEXT,
  semester TEXT,
  total_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  safe_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 500), 1), 500);
  safe_offset INTEGER := GREATEST(COALESCE(p_offset, 0), 0);
BEGIN
  IF public.current_user_role() IS NULL
     OR public.current_user_role() NOT IN ('department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to view the attendance student roster.';
  END IF;

  RETURN QUERY
  SELECT
    student.id,
    student.full_name,
    student.roll_number,
    student.reg_number,
    student.session,
    student.semester,
    COUNT(*) OVER ()::BIGINT
  FROM public.profiles AS student
  WHERE student.role = 'student'
    AND student.status = 'active'
  ORDER BY
    student.session NULLS LAST,
    student.semester NULLS LAST,
    student.roll_number NULLS LAST,
    student.id
  LIMIT safe_limit
  OFFSET safe_offset;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_attendance_student_roster(INTEGER, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_student_roster(INTEGER, INTEGER)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.update_student_profile(
  p_student_id UUID,
  p_full_name TEXT,
  p_roll_number TEXT,
  p_reg_number TEXT,
  p_session TEXT,
  p_batch TEXT,
  p_year TEXT,
  p_phone TEXT,
  p_guardian_phone TEXT,
  p_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  actor_role TEXT;
  actor_name TEXT;
  old_student public.profiles%ROWTYPE;
  updated_fields TEXT[];
BEGIN
  actor_role := public.current_user_role();
  IF actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to update student records.';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('active', 'inactive') THEN
    RAISE EXCEPTION 'Student status must be active or inactive.';
  END IF;

  IF NULLIF(BTRIM(p_full_name), '') IS NULL THEN
    RAISE EXCEPTION 'Student name cannot be empty.';
  END IF;

  SELECT *
  INTO old_student
  FROM public.profiles AS student_profile
  WHERE student_profile.id = p_student_id
    AND student_profile.role = 'student'
    AND student_profile.status IS DISTINCT FROM 'pending'
    AND (
      actor_role <> 'teacher'
      OR EXISTS (
        SELECT 1
        FROM public.class_routines AS assigned_routine
        JOIN public.teachers AS assigned_teacher
          ON assigned_teacher.id = assigned_routine.teacher_id
         AND assigned_teacher.profile_id = auth.uid()
         AND assigned_teacher.is_active = TRUE
        JOIN public.course_offerings AS assigned_offering
          ON assigned_offering.id = assigned_routine.course_offering_id
        JOIN public.academic_sessions AS assigned_session
          ON assigned_session.id = assigned_offering.academic_session_id
        WHERE assigned_session.session_name = student_profile.session
          AND CASE assigned_offering.year
            WHEN 1 THEN '১ম বর্ষ'
            WHEN 2 THEN '২য় বর্ষ'
            WHEN 3 THEN '৩য় বর্ষ'
            WHEN 4 THEN '৪র্থ বর্ষ'
            ELSE NULL
          END = student_profile.semester
      )
    )
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student account was not found or is not eligible for staff management.';
  END IF;

  updated_fields := ARRAY_REMOVE(ARRAY[
    CASE WHEN old_student.full_name IS DISTINCT FROM BTRIM(p_full_name) THEN 'full_name' END,
    CASE WHEN old_student.roll_number IS DISTINCT FROM NULLIF(BTRIM(COALESCE(p_roll_number, '')), '') THEN 'roll_number' END,
    CASE WHEN old_student.reg_number IS DISTINCT FROM NULLIF(BTRIM(COALESCE(p_reg_number, '')), '') THEN 'reg_number' END,
    CASE WHEN old_student.session IS DISTINCT FROM NULLIF(BTRIM(COALESCE(p_session, '')), '') THEN 'session' END,
    CASE WHEN old_student.batch IS DISTINCT FROM NULLIF(BTRIM(COALESCE(p_batch, '')), '') THEN 'batch' END,
    CASE WHEN old_student.semester IS DISTINCT FROM NULLIF(BTRIM(COALESCE(p_year, '')), '') THEN 'year' END,
    CASE WHEN actor_role <> 'teacher' AND old_student.phone IS DISTINCT FROM NULLIF(BTRIM(COALESCE(p_phone, '')), '') THEN 'phone' END,
    CASE WHEN actor_role <> 'teacher' AND old_student.guardian_phone IS DISTINCT FROM NULLIF(BTRIM(COALESCE(p_guardian_phone, '')), '') THEN 'guardian_phone' END,
    CASE WHEN old_student.status IS DISTINCT FROM p_status THEN 'status' END
  ], NULL);

  IF CARDINALITY(updated_fields) = 0 THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET
    full_name = BTRIM(p_full_name),
    roll_number = NULLIF(BTRIM(COALESCE(p_roll_number, '')), ''),
    reg_number = NULLIF(BTRIM(COALESCE(p_reg_number, '')), ''),
    session = NULLIF(BTRIM(COALESCE(p_session, '')), ''),
    batch = NULLIF(BTRIM(COALESCE(p_batch, '')), ''),
    semester = NULLIF(BTRIM(COALESCE(p_year, '')), ''),
    phone = CASE WHEN actor_role <> 'teacher' THEN NULLIF(BTRIM(COALESCE(p_phone, '')), '') ELSE phone END,
    guardian_phone = CASE WHEN actor_role <> 'teacher' THEN NULLIF(BTRIM(COALESCE(p_guardian_phone, '')), '') ELSE guardian_phone END,
    status = p_status,
    updated_at = NOW()
  WHERE id = p_student_id;

  SELECT profile.full_name
  INTO actor_name
  FROM public.profiles AS profile
  WHERE profile.id = auth.uid();

  INSERT INTO public.audit_logs (
    actor_id, actor_name, action, resource_type, resource_id, details
  )
  VALUES (
    auth.uid(),
    COALESCE(actor_name, 'Authorized staff'),
    'student_profile_updated',
    'student_profile',
    p_student_id::TEXT,
    jsonb_build_object(
      'updated_fields', updated_fields,
      'previous_status', old_student.status,
      'new_status', p_status,
      'actor_role', actor_role
    )::TEXT
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.update_student_profile(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_student_profile(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.get_student_management_page(
  p_search TEXT DEFAULT NULL,
  p_session TEXT DEFAULT NULL,
  p_year TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  roll_number TEXT,
  reg_number TEXT,
  session TEXT,
  batch TEXT,
  semester TEXT,
  department TEXT,
  email TEXT,
  phone TEXT,
  guardian_phone TEXT,
  role TEXT,
  status TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  attendance_percentage NUMERIC,
  absent_count BIGINT,
  total_classes BIGINT,
  attendance_threshold NUMERIC,
  total_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  actor_role TEXT;
BEGIN
  actor_role := public.current_user_role();
  IF actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to view student management data.';
  END IF;

  RETURN QUERY
  WITH filtered_students AS (
    SELECT profile.*
    FROM public.profiles AS profile
    WHERE profile.role = 'student'
      AND profile.status IS DISTINCT FROM 'pending'
      AND (NULLIF(BTRIM(p_search), '') IS NULL
        OR profile.full_name ILIKE '%' || BTRIM(p_search) || '%'
        OR COALESCE(profile.roll_number, '') ILIKE '%' || BTRIM(p_search) || '%'
        OR COALESCE(profile.reg_number, '') ILIKE '%' || BTRIM(p_search) || '%')
      AND (NULLIF(BTRIM(p_session), '') IS NULL OR profile.session = BTRIM(p_session))
      AND (NULLIF(BTRIM(p_year), '') IS NULL OR profile.semester = BTRIM(p_year))
      AND (
        actor_role <> 'teacher'
        OR EXISTS (
          SELECT 1
          FROM public.class_routines AS assigned_routine
          JOIN public.teachers AS assigned_teacher
            ON assigned_teacher.id = assigned_routine.teacher_id
           AND assigned_teacher.profile_id = auth.uid()
           AND assigned_teacher.is_active = TRUE
          JOIN public.course_offerings AS assigned_offering
            ON assigned_offering.id = assigned_routine.course_offering_id
          JOIN public.academic_sessions AS assigned_session
            ON assigned_session.id = assigned_offering.academic_session_id
          WHERE assigned_session.session_name = profile.session
            AND CASE assigned_offering.year
              WHEN 1 THEN '১ম বর্ষ'
              WHEN 2 THEN '২য় বর্ষ'
              WHEN 3 THEN '৩য় বর্ষ'
              WHEN 4 THEN '৪র্থ বর্ষ'
              ELSE NULL
            END = profile.semester
        )
      )
  )
  SELECT
    student.id,
    student.full_name,
    student.roll_number,
    student.reg_number,
    student.session,
    student.batch,
    student.semester,
    student.department,
    CASE WHEN actor_role IN ('department_admin', 'super_admin') THEN student.email ELSE NULL END,
    CASE WHEN actor_role IN ('department_admin', 'super_admin') THEN student.phone ELSE NULL END,
    CASE WHEN actor_role IN ('department_admin', 'super_admin') THEN student.guardian_phone ELSE NULL END,
    student.role,
    student.status,
    student.created_at,
    student.updated_at,
    CASE
      WHEN COALESCE(attendance.total_classes, 0) = 0 THEN NULL
      ELSE ROUND(
        (
          attendance.present_count
          + attendance.late_count * COALESCE(settings.late_credit_weight, 0.5)
        ) / attendance.total_classes * 100,
        2
      )
    END,
    COALESCE(attendance.absent_count, 0)::BIGINT,
    COALESCE(attendance.total_classes, 0)::BIGINT,
    settings.min_attendance_threshold::NUMERIC,
    COUNT(*) OVER ()::BIGINT
  FROM filtered_students AS student
  LEFT JOIN LATERAL (
    SELECT
      COUNT(*)::BIGINT AS total_classes,
      COUNT(*) FILTER (WHERE record.status = 'present')::BIGINT AS present_count,
      COUNT(*) FILTER (WHERE record.status = 'late')::BIGINT AS late_count,
      COUNT(*) FILTER (WHERE record.status NOT IN ('present', 'late'))::BIGINT AS absent_count
    FROM public.attendance_records AS record
    JOIN public.attendance_sessions AS attendance_session
      ON attendance_session.id = record.session_id
    LEFT JOIN public.course_offerings AS offering
      ON offering.id = attendance_session.course_offering_id
    LEFT JOIN public.academic_sessions AS academic_session
      ON academic_session.id = offering.academic_session_id
    WHERE record.student_id = student.id
      AND (
        (
          attendance_session.course_offering_id IS NULL
          AND attendance_session.semester = student.semester
        )
        OR (
          academic_session.session_name = student.session
          AND CASE offering.year
            WHEN 1 THEN '১ম বর্ষ'
            WHEN 2 THEN '২য় বর্ষ'
            WHEN 3 THEN '৩য় বর্ষ'
            WHEN 4 THEN '৪র্থ বর্ষ'
            ELSE NULL
          END = student.semester
        )
      )
  ) AS attendance ON TRUE
  LEFT JOIN LATERAL (
    SELECT
      setting.min_attendance_threshold,
      setting.late_credit_weight
    FROM public.attendance_settings AS setting
    ORDER BY setting.updated_at DESC
    LIMIT 1
  ) AS settings ON TRUE
  ORDER BY student.created_at DESC, student.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_management_page(TEXT, TEXT, TEXT, INTEGER, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_management_page(TEXT, TEXT, TEXT, INTEGER, INTEGER)
  TO authenticated;

COMMENT ON FUNCTION public.get_student_management_page(TEXT, TEXT, TEXT, INTEGER, INTEGER)
  IS 'Returns a bounded, server-paginated student list with per-student attendance aggregates for authorized department staff.';


-- RLS controls which rows a teacher may update. This trigger additionally
-- constrains which columns teachers may change on student rows because
-- PostgreSQL column grants are shared by the authenticated database role.
CREATE OR REPLACE FUNCTION public.guard_teacher_student_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO public, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL
     AND public.current_user_role() = 'teacher'
     AND OLD.role = 'student' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.department IS DISTINCT FROM OLD.department
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.address IS DISTINCT FROM OLD.address
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Teachers may update only the permitted student information fields.';
    END IF;
  END IF;

  -- Column grants are shared by the authenticated database role. Prevent a
  -- student from changing their own institutional identity fields now that
  -- staff receive permission to edit those same columns.
  IF auth.uid() = OLD.id AND OLD.role = 'student' THEN
    IF NEW.roll_number IS DISTINCT FROM OLD.roll_number
       OR NEW.reg_number IS DISTINCT FROM OLD.reg_number
       OR NEW.session IS DISTINCT FROM OLD.session
       OR NEW.batch IS DISTINCT FROM OLD.batch
       OR NEW.semester IS DISTINCT FROM OLD.semester
       OR NEW.department IS DISTINCT FROM OLD.department
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Students cannot change institution-managed academic identity or account status fields.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS profiles_guard_teacher_student_update ON public.profiles;
CREATE TRIGGER profiles_guard_teacher_student_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_teacher_student_profile_update();

REVOKE ALL ON FUNCTION public.guard_teacher_student_profile_update()
  FROM PUBLIC, anon, authenticated;

COMMIT;
