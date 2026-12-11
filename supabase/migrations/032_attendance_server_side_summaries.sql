-- Replace unbounded browser-side attendance history reads with bounded
-- session summaries and database-side report aggregation.

BEGIN;

-- The attendance report filters by course_id; index this high-value FK.
CREATE INDEX IF NOT EXISTS attendance_sessions_course_id_idx
  ON public.attendance_sessions (course_id);


CREATE OR REPLACE FUNCTION public.get_attendance_session_summaries(
  p_session_ids UUID[]
)
RETURNS TABLE (
  session_id UUID,
  present_count BIGINT,
  late_count BIGINT,
  absent_count BIGINT,
  total_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
BEGIN
  IF public.current_user_role() IS NULL OR public.current_user_role() NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to view attendance session summaries.';
  END IF;

  RETURN QUERY
  SELECT
    record.session_id,
    COUNT(*) FILTER (WHERE record.status = 'present')::BIGINT,
    COUNT(*) FILTER (WHERE record.status = 'late')::BIGINT,
    COUNT(*) FILTER (WHERE record.status NOT IN ('present', 'late'))::BIGINT,
    COUNT(*)::BIGINT
  FROM public.attendance_records AS record
  WHERE record.session_id = ANY(COALESCE(p_session_ids, ARRAY[]::UUID[]))
  GROUP BY record.session_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_attendance_session_summaries(UUID[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_session_summaries(UUID[])
  TO authenticated;

CREATE OR REPLACE FUNCTION public.get_attendance_report(
  p_session TEXT DEFAULT NULL,
  p_year TEXT DEFAULT NULL,
  p_course_id UUID DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 500,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  student_id UUID,
  full_name TEXT,
  roll_number TEXT,
  reg_number TEXT,
  session TEXT,
  semester TEXT,
  total_classes BIGINT,
  present_count BIGINT,
  late_count BIGINT,
  absent_count BIGINT,
  attendance_credits NUMERIC,
  attendance_percentage NUMERIC,
  total_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
BEGIN
  IF public.current_user_role() IS NULL OR public.current_user_role() NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to view attendance reports.';
  END IF;

  RETURN QUERY
  WITH filtered_students AS (
    SELECT profile.*
    FROM public.profiles AS profile
    WHERE profile.role = 'student'
      AND profile.status = 'active'
      AND (NULLIF(BTRIM(p_session), '') IS NULL OR profile.session = BTRIM(p_session))
      AND (NULLIF(BTRIM(p_year), '') IS NULL OR profile.semester = BTRIM(p_year))
      AND (NULLIF(BTRIM(p_search), '') IS NULL
        OR profile.full_name ILIKE '%' || BTRIM(p_search) || '%'
        OR COALESCE(profile.roll_number, '') ILIKE '%' || BTRIM(p_search) || '%')
  )
  SELECT
    student.id,
    student.full_name,
    student.roll_number,
    student.reg_number,
    student.session,
    student.semester,
    COALESCE(attendance.total_classes, 0)::BIGINT,
    COALESCE(attendance.present_count, 0)::BIGINT,
    COALESCE(attendance.late_count, 0)::BIGINT,
    COALESCE(attendance.absent_count, 0)::BIGINT,
    COALESCE(attendance.present_count, 0)
      + COALESCE(attendance.late_count, 0) * COALESCE(settings.late_credit_weight, 0.5),
    CASE
      WHEN COALESCE(attendance.total_classes, 0) = 0 THEN NULL::NUMERIC
      ELSE ROUND(
        (
          COALESCE(attendance.present_count, 0)
          + COALESCE(attendance.late_count, 0) * COALESCE(settings.late_credit_weight, 0.5)
        ) / attendance.total_classes * 100,
        2
      )
    END,
    COUNT(*) OVER ()::BIGINT
  FROM filtered_students AS student
  LEFT JOIN LATERAL (
    SELECT
      COUNT(*)::BIGINT AS total_classes,
      COUNT(*) FILTER (WHERE record.status = 'present')::BIGINT AS present_count,
      COUNT(*) FILTER (WHERE record.status = 'late')::BIGINT AS late_count,
      COUNT(*) FILTER (
        WHERE record.status IS NULL OR record.status NOT IN ('present', 'late')
      )::BIGINT AS absent_count
    FROM public.attendance_sessions AS attendance_session
    LEFT JOIN public.course_offerings AS offering
      ON offering.id = attendance_session.course_offering_id
    LEFT JOIN public.academic_sessions AS academic_session
      ON academic_session.id = offering.academic_session_id
    LEFT JOIN public.attendance_records AS record
      ON record.session_id = attendance_session.id
     AND record.student_id = student.id
    WHERE (p_course_id IS NULL OR attendance_session.course_id = p_course_id)
      AND (NULLIF(BTRIM(p_year), '') IS NULL OR attendance_session.semester = BTRIM(p_year))
      AND (
        (
          attendance_session.course_offering_id IS NULL
          AND record.id IS NOT NULL
        )
        OR (
          attendance_session.course_offering_id IS NOT NULL
          AND academic_session.session_name = student.session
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
    SELECT setting.late_credit_weight
    FROM public.attendance_settings AS setting
    ORDER BY setting.updated_at DESC
    LIMIT 1
  ) AS settings ON TRUE
  ORDER BY student.session, student.semester, student.roll_number NULLS LAST, student.full_name
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 500), 1), 500)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.get_attendance_report(TEXT, TEXT, UUID, TEXT, INTEGER, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_report(TEXT, TEXT, UUID, TEXT, INTEGER, INTEGER)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.get_attendance_dashboard_summary()
RETURNS TABLE (
  overall_avg_attendance NUMERIC,
  recent_sessions JSONB
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  late_weight NUMERIC := 0.5;
BEGIN
  IF public.current_user_role() IS NULL OR public.current_user_role() NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to view the attendance dashboard.';
  END IF;

  SELECT COALESCE(
    (
      SELECT setting.late_credit_weight
      FROM public.attendance_settings AS setting
      ORDER BY setting.updated_at DESC
      LIMIT 1
    ),
    0.5
  )
  INTO late_weight;

  RETURN QUERY
  WITH student_totals AS (
    SELECT
      student.id,
      COUNT(attendance_session.id)::BIGINT AS total_classes,
      COUNT(*) FILTER (WHERE record.status = 'present')::BIGINT AS present_count,
      COUNT(*) FILTER (WHERE record.status = 'late')::BIGINT AS late_count
    FROM public.profiles AS student
    JOIN public.attendance_sessions AS attendance_session
      ON (
        (
          attendance_session.course_offering_id IS NULL
          AND EXISTS (
            SELECT 1
            FROM public.attendance_records AS legacy_record
            WHERE legacy_record.session_id = attendance_session.id
              AND legacy_record.student_id = student.id
          )
        )
        OR (
          attendance_session.course_offering_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.course_offerings AS offering
            JOIN public.academic_sessions AS academic_session
              ON academic_session.id = offering.academic_session_id
            WHERE offering.id = attendance_session.course_offering_id
              AND academic_session.session_name = student.session
              AND CASE offering.year
                WHEN 1 THEN '১ম বর্ষ'
                WHEN 2 THEN '২য় বর্ষ'
                WHEN 3 THEN '৩য় বর্ষ'
                WHEN 4 THEN '৪র্থ বর্ষ'
                ELSE NULL
              END = student.semester
          )
        )
      )
    LEFT JOIN public.attendance_records AS record
      ON record.session_id = attendance_session.id
     AND record.student_id = student.id
    WHERE student.role = 'student'
      AND student.status = 'active'
    GROUP BY student.id
  ),
  overall AS (
    SELECT
      CASE
        WHEN COALESCE(SUM(total_classes), 0) = 0 THEN NULL
        ELSE ROUND(
          SUM(present_count + late_count * late_weight)
          / SUM(total_classes) * 100,
          2
        )
      END AS average
    FROM student_totals
  ),
  recent AS (
    SELECT
      attendance_session.id,
      attendance_session.class_date,
      attendance_session.course_title,
      attendance_session.semester,
      attendance_session.start_time,
      COUNT(record.id) FILTER (WHERE record.status = 'present')::BIGINT AS present_count,
      COUNT(record.id) FILTER (WHERE record.status = 'late')::BIGINT AS late_count,
      COUNT(record.id) FILTER (WHERE record.status NOT IN ('present', 'late'))::BIGINT AS absent_count
    FROM public.attendance_sessions AS attendance_session
    LEFT JOIN public.attendance_records AS record
      ON record.session_id = attendance_session.id
    GROUP BY attendance_session.id
    ORDER BY attendance_session.class_date DESC, attendance_session.start_time DESC
    LIMIT 3
  )
  SELECT
    overall.average,
    COALESCE(
      (SELECT jsonb_agg(
        jsonb_build_object(
          'id', recent.id,
          'class_date', recent.class_date,
          'course_title', recent.course_title,
          'semester', recent.semester,
          'start_time', recent.start_time,
          'present_count', recent.present_count,
          'late_count', recent.late_count,
          'absent_count', recent.absent_count
        )
        ORDER BY recent.class_date DESC, recent.start_time DESC
      ) FROM recent),
      '[]'::JSONB
    )
  FROM overall;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_attendance_dashboard_summary()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_dashboard_summary()
  TO authenticated;

COMMIT;
