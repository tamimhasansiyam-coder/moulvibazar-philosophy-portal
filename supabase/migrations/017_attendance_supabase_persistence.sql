-- 017: Move attendance sessions and records to Supabase with atomic, RLS-bound writes.
-- Existing browser-local demo/cache records are intentionally not imported.
-- The authenticated admin workflow writes through one invoker RPC so a failed
-- record batch cannot leave a partially saved attendance session.

GRANT SELECT ON public.courses TO anon, authenticated;
GRANT SELECT ON public.attendance_settings TO anon, authenticated;
GRANT SELECT ON public.attendance_sessions TO authenticated;
GRANT SELECT ON public.attendance_records TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.attendance_sessions TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.attendance_records TO authenticated;

-- Seed the six course options already used by the portal UI, without
-- overwriting any existing production course metadata.
INSERT INTO public.courses (code, title, semester, credits)
VALUES
  ('PHIL-101', 'দর্শনের ভূমিকা (Introduction to Philosophy)', '১ম বর্ষ / ১ম সেমিস্টার', 4.0),
  ('PHIL-102', 'যুক্তিবিদ্যা (Introduction to Logic)', '১ম বর্ষ / ২য় সেমিস্টার', 4.0),
  ('PHIL-201', 'পাশ্চাত্য দর্শনের ইতিহাস: প্রাচীন ও মধ্যযুগ', '২য় বর্ষ / ৩য় সেমিস্টার', 4.0),
  ('PHIL-202', 'সাধারণ নীতিবিদ্যা (General Ethics)', '২য় বর্ষ / ৪র্থ সেমিস্টার', 4.0),
  ('PHIL-301', 'মুসলিম দর্শন ও আধুনিক চিন্তাধারা', '৩য় বর্ষ / ৫ম সেমিস্টার', 4.0),
  ('PHIL-401', 'সমকালীন দর্শন ও জ্ঞানতত্ত্ব', '৪র্থ বর্ষ / ৭ম সেমিস্টার', 4.0)
ON CONFLICT (code) DO NOTHING;

CREATE OR REPLACE FUNCTION public.save_attendance_session(
  p_session_id UUID,
  p_class_date DATE,
  p_course_id UUID,
  p_course_title TEXT,
  p_semester TEXT,
  p_start_time TEXT,
  p_records JSONB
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
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an active Department Admin or designated Developer can manage attendance.';
  END IF;

  IF p_class_date IS NULL OR p_course_id IS NULL
     OR NULLIF(trim(p_course_title), '') IS NULL
     OR NULLIF(trim(p_semester), '') IS NULL
     OR NULLIF(trim(p_start_time), '') IS NULL
     OR jsonb_typeof(p_records) <> 'array' THEN
    RAISE EXCEPTION 'Attendance session details and a records array are required.';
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
     AND student.role = 'student'
     AND student.status = 'active'
    WHERE student.id IS NULL
       OR COALESCE(item->>'status', '') NOT IN ('present', 'late', 'absent')
       OR length(COALESCE(item->>'note', '')) > 1000
  ) THEN
    RAISE EXCEPTION 'Attendance contains an invalid, inactive, or non-student record.';
  END IF;

  IF p_session_id IS NULL THEN
    INSERT INTO public.attendance_sessions
      (class_date, course_id, course_title, semester, start_time, creator_id, late_credit_rule)
    SELECT p_class_date, p_course_id, trim(p_course_title), trim(p_semester),
           trim(p_start_time), auth.uid(), settings.late_credit_weight
    FROM public.attendance_settings settings
    ORDER BY settings.updated_at DESC
    LIMIT 1
    RETURNING id INTO saved_session_id;

    IF saved_session_id IS NULL THEN
      INSERT INTO public.attendance_sessions
        (class_date, course_id, course_title, semester, start_time, creator_id, late_credit_rule)
      VALUES (p_class_date, p_course_id, trim(p_course_title), trim(p_semester),
              trim(p_start_time), auth.uid(), 0.50)
      RETURNING id INTO saved_session_id;
    END IF;
  ELSE
    UPDATE public.attendance_sessions
    SET class_date = p_class_date,
        course_id = p_course_id,
        course_title = trim(p_course_title),
        semester = trim(p_semester),
        start_time = trim(p_start_time)
    WHERE id = p_session_id
    RETURNING id INTO saved_session_id;

    IF saved_session_id IS NULL THEN
      RAISE EXCEPTION 'Attendance session was not found or cannot be updated.';
    END IF;

    DELETE FROM public.attendance_records WHERE session_id = saved_session_id;
  END IF;

  INSERT INTO public.attendance_records
    (session_id, student_id, status, recorded_by, note)
  SELECT
    saved_session_id,
    (item->>'student_id')::UUID,
    item->>'status',
    auth.uid(),
    NULLIF(item->>'note', '')
  FROM jsonb_array_elements(p_records) AS item;

  RETURN saved_session_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_attendance_session(UUID, DATE, UUID, TEXT, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_attendance_session(UUID, DATE, UUID, TEXT, TEXT, TEXT, JSONB)
  TO authenticated;
