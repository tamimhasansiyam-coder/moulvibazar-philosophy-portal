-- 027: Require a verified course offering for new attendance sessions.
-- Historical attendance rows remain nullable and are never auto-mapped.

BEGIN;

CREATE OR REPLACE FUNCTION public.save_attendance_session(
  p_session_id UUID,
  p_class_date DATE,
  p_course_id UUID,
  p_course_title TEXT,
  p_semester TEXT,
  p_start_time TEXT,
  p_records JSONB,
  p_course_offering_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  saved_session_id UUID;
  record_count INTEGER;
  distinct_student_count INTEGER;
  existing_offering_id UUID;
  offering_session_name TEXT;
  offering_year SMALLINT;
  offering_year_label TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an authorized department staff account can manage attendance.';
  END IF;

  IF p_class_date IS NULL OR p_course_id IS NULL
     OR NULLIF(trim(p_course_title), '') IS NULL
     OR NULLIF(trim(p_semester), '') IS NULL
     OR NULLIF(trim(p_start_time), '') IS NULL
     OR jsonb_typeof(p_records) <> 'array' THEN
    RAISE EXCEPTION 'Attendance session details and a records array are required.';
  END IF;

  IF p_session_id IS NULL AND p_course_offering_id IS NULL THEN
    RAISE EXCEPTION 'Select a course offering with its academic session and year.';
  END IF;

  IF p_course_offering_id IS NOT NULL THEN
    SELECT s.session_name, co.year
      INTO offering_session_name, offering_year
    FROM public.course_offerings co
    JOIN public.academic_sessions s ON s.id = co.academic_session_id
    WHERE co.id = p_course_offering_id AND co.course_id = p_course_id
      AND co.is_active = true AND s.is_active = true;
    IF offering_session_name IS NULL THEN
      RAISE EXCEPTION 'The selected course offering is inactive or does not match the selected course.';
    END IF;
    offering_year_label := CASE offering_year WHEN 1 THEN '১ম বর্ষ' WHEN 2 THEN '২য় বর্ষ' WHEN 3 THEN '৩য় বর্ষ' ELSE '৪র্থ বর্ষ' END;
    IF p_semester IS DISTINCT FROM offering_year_label THEN
      RAISE EXCEPTION 'The selected year does not match the course offering.';
    END IF;
  END IF;

  IF p_session_id IS NOT NULL THEN
    SELECT course_offering_id INTO existing_offering_id
    FROM public.attendance_sessions WHERE id = p_session_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Attendance session was not found or cannot be updated.'; END IF;
    IF existing_offering_id IS NOT NULL AND existing_offering_id IS DISTINCT FROM p_course_offering_id THEN
      RAISE EXCEPTION 'The course offering of an existing attendance record cannot be changed.';
    END IF;
    IF existing_offering_id IS NULL AND p_course_offering_id IS NULL THEN
      RAISE EXCEPTION 'This is a legacy attendance record without a verified offering. Map it before editing.';
    END IF;
    IF existing_offering_id IS NULL AND EXISTS (
      SELECT 1
      FROM public.attendance_records ar
      JOIN public.profiles p ON p.id = ar.student_id
      WHERE ar.session_id = p_session_id
        AND (p.session IS DISTINCT FROM offering_session_name OR p.semester IS DISTINCT FROM offering_year_label)
    ) THEN
      RAISE EXCEPTION 'The legacy attendance roster contains students from another session/year. It cannot be mapped to this offering; historical records were preserved.';
    END IF;
  END IF;

  SELECT count(*), count(DISTINCT (item->>'student_id')::UUID)
    INTO record_count, distinct_student_count
  FROM jsonb_array_elements(p_records) AS item;

  IF record_count = 0 OR record_count <> distinct_student_count THEN
    RAISE EXCEPTION 'Attendance must contain unique student records.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_records) AS item
    LEFT JOIN public.profiles student
      ON student.id = (item->>'student_id')::UUID
     AND student.role = 'student' AND student.status = 'active'
     AND (p_course_offering_id IS NULL OR (student.session = offering_session_name AND student.semester = offering_year_label))
    WHERE student.id IS NULL
       OR COALESCE(item->>'status', '') NOT IN ('present', 'late', 'absent')
       OR length(COALESCE(item->>'note', '')) > 1000
  ) THEN
    RAISE EXCEPTION 'Attendance contains an invalid, inactive, or non-student record.';
  END IF;

  IF p_session_id IS NULL THEN
    INSERT INTO public.attendance_sessions
      (class_date, course_id, course_title, semester, start_time, creator_id, late_credit_rule, course_offering_id)
    SELECT p_class_date, p_course_id, trim(p_course_title), trim(p_semester),
           trim(p_start_time), auth.uid(), settings.late_credit_weight, p_course_offering_id
    FROM public.attendance_settings settings
    ORDER BY settings.updated_at DESC LIMIT 1
    RETURNING id INTO saved_session_id;

    IF saved_session_id IS NULL THEN
      INSERT INTO public.attendance_sessions
        (class_date, course_id, course_title, semester, start_time, creator_id, late_credit_rule, course_offering_id)
      VALUES (p_class_date, p_course_id, trim(p_course_title), trim(p_semester),
              trim(p_start_time), auth.uid(), 0.50, p_course_offering_id)
      RETURNING id INTO saved_session_id;
    END IF;
  ELSE
    UPDATE public.attendance_sessions
    SET class_date = p_class_date, course_id = p_course_id,
        course_title = trim(p_course_title), semester = trim(p_semester),
        start_time = trim(p_start_time), course_offering_id = p_course_offering_id
    WHERE id = p_session_id RETURNING id INTO saved_session_id;
  END IF;

  INSERT INTO public.attendance_records(session_id, student_id, status, recorded_by, note)
  SELECT saved_session_id, (item->>'student_id')::UUID, item->>'status',
         auth.uid(), NULLIF(item->>'note', '')
  FROM jsonb_array_elements(p_records) AS item
  ON CONFLICT (session_id, student_id) DO UPDATE
    SET status = EXCLUDED.status,
        recorded_by = EXCLUDED.recorded_by,
        note = EXCLUDED.note,
        updated_at = now();

  RETURN saved_session_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_attendance_session(UUID, DATE, UUID, TEXT, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_attendance_session(UUID, DATE, UUID, TEXT, TEXT, TEXT, JSONB, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_attendance_session(UUID, DATE, UUID, TEXT, TEXT, TEXT, JSONB, UUID)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
