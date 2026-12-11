-- Restore only the two read RPCs required by the current student and attendance report pages.
-- Deliberately excludes the broader policy, trigger, and write-RPC changes in migrations 031/032.
BEGIN;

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
  IF auth.uid() IS NULL OR actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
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
      -- All active teachers can view the full student directory so staff can
      -- cover student-management work when a colleague is absent.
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
    student.email,
    student.phone,
    student.guardian_phone,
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
  IS 'Returns a bounded, server-paginated student list with attendance aggregates and all student/guardian phone contact fields for authorized staff;

REVOKE ALL ON FUNCTION public.get_student_management_page(TEXT, TEXT, TEXT, INTEGER, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_management_page(TEXT, TEXT, TEXT, INTEGER, INTEGER)
  TO authenticated;



REVOKE ALL ON FUNCTION public.get_attendance_report(TEXT, TEXT, UUID, TEXT, INTEGER, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_report(TEXT, TEXT, UUID, TEXT, INTEGER, INTEGER)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
