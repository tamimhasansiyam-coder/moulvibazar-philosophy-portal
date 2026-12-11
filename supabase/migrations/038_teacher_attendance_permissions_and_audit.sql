-- 038: Allow teachers to record new attendance for any valid course offering.
-- Historical attendance corrections and deletion remain administrator-only.
-- Every attendance row change receives an immutable before/after audit event.

BEGIN;

-- Teachers may load the minimal roster needed to take attendance.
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
  actor_role TEXT := public.current_user_role();
  safe_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 500), 1), 500);
  safe_offset INTEGER := GREATEST(COALESCE(p_offset, 0), 0);
BEGIN
  IF auth.uid() IS NULL OR actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to view the attendance student roster.';
  END IF;

  RETURN QUERY
  SELECT student.id, student.full_name, student.roll_number, student.reg_number,
         student.session, student.semester, COUNT(*) OVER ()::BIGINT
  FROM public.profiles AS student
  WHERE student.role = 'student' AND student.status = 'active'
  ORDER BY student.session NULLS LAST, student.semester NULLS LAST,
           student.roll_number NULLS LAST, student.id
  LIMIT safe_limit OFFSET safe_offset;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_attendance_student_roster(INTEGER, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_student_roster(INTEGER, INTEGER)
  TO authenticated;

-- Session summaries expose aggregate counts only; full attendance reports stay admin-only.
CREATE OR REPLACE FUNCTION public.get_attendance_session_summaries(p_session_ids UUID[])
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
DECLARE
  actor_role TEXT := public.current_user_role();
BEGIN
  IF auth.uid() IS NULL OR actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to view attendance session summaries.';
  END IF;

  RETURN QUERY
  SELECT record.session_id,
         COUNT(*) FILTER (WHERE record.status = 'present')::BIGINT,
         COUNT(*) FILTER (WHERE record.status = 'late')::BIGINT,
         COUNT(*) FILTER (WHERE record.status = 'absent')::BIGINT,
         COUNT(*)::BIGINT
  FROM public.attendance_records AS record
  JOIN public.attendance_sessions AS attendance_session
    ON attendance_session.id = record.session_id
  WHERE record.session_id = ANY(COALESCE(p_session_ids, ARRAY[]::UUID[]))
  GROUP BY record.session_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_attendance_session_summaries(UUID[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_session_summaries(UUID[])
  TO authenticated;

-- Validate teacher-created session rows even if a client bypasses the RPC.
CREATE OR REPLACE FUNCTION public.guard_attendance_session_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  actor_role TEXT := public.current_user_role();
  offering_session TEXT;
  offering_year SMALLINT;
  canonical_title TEXT;
  year_label TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Attendance changes require a signed-in active account.';
  END IF;

  IF TG_OP <> 'INSERT' THEN
    IF actor_role IS NULL OR actor_role NOT IN ('department_admin', 'super_admin') THEN
      RAISE EXCEPTION 'Teachers may not edit or delete historical attendance sessions.';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to create attendance sessions.';
  END IF;

  IF NEW.creator_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Attendance session creator must match the signed-in account.';
  END IF;

  IF NEW.course_offering_id IS NULL THEN
    RAISE EXCEPTION 'Select a verified course offering before creating attendance.';
  END IF;

  SELECT academic_session.session_name, offering.year, course.title
    INTO offering_session, offering_year, canonical_title
  FROM public.course_offerings AS offering
  JOIN public.academic_sessions AS academic_session
    ON academic_session.id = offering.academic_session_id
  JOIN public.courses AS course ON course.id = offering.course_id
  WHERE offering.id = NEW.course_offering_id
    AND offering.course_id = NEW.course_id
    AND offering.is_active = TRUE
    AND academic_session.is_active = TRUE
    AND course.is_active = TRUE;

  IF offering_session IS NULL THEN
    RAISE EXCEPTION 'The selected course offering is inactive or does not match the selected course.';
  END IF;

  year_label := CASE offering_year
    WHEN 1 THEN '১ম বর্ষ' WHEN 2 THEN '২য় বর্ষ'
    WHEN 3 THEN '৩য় বর্ষ' WHEN 4 THEN '৪র্থ বর্ষ' ELSE NULL
  END;

  IF NEW.course_title IS DISTINCT FROM canonical_title
     OR NEW.semester IS DISTINCT FROM year_label THEN
    RAISE EXCEPTION 'Course title or academic year does not match the selected course offering.';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS attendance_sessions_guard_write ON public.attendance_sessions;
CREATE TRIGGER attendance_sessions_guard_write
  BEFORE INSERT OR UPDATE OR DELETE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.guard_attendance_session_write();

-- Teacher inserts are constrained to a session they created and the offering's
-- matching active student cohort. Teachers cannot update/delete attendance rows.
CREATE OR REPLACE FUNCTION public.guard_attendance_record_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  actor_role TEXT := public.current_user_role();
  session_creator UUID;
  offering_session TEXT;
  offering_year SMALLINT;
  student_session TEXT;
  student_year TEXT;
  expected_year TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Attendance changes require a signed-in active account.';
  END IF;

  IF TG_OP <> 'INSERT' THEN
    IF actor_role IS NULL OR actor_role NOT IN ('department_admin', 'super_admin') THEN
      RAISE EXCEPTION 'Teachers may not edit or delete historical attendance records.';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
  END IF;

  IF actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to create attendance records.';
  END IF;

  SELECT attendance_session.creator_id, academic_session.session_name, offering.year
    INTO session_creator, offering_session, offering_year
  FROM public.attendance_sessions AS attendance_session
  JOIN public.course_offerings AS offering
    ON offering.id = attendance_session.course_offering_id
  JOIN public.academic_sessions AS academic_session
    ON academic_session.id = offering.academic_session_id
  WHERE attendance_session.id = NEW.session_id
    AND offering.is_active = TRUE
    AND academic_session.is_active = TRUE;

  IF offering_session IS NULL THEN
    RAISE EXCEPTION 'Attendance requires an active, verified course offering.';
  END IF;

  IF actor_role = 'teacher' AND session_creator IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Teachers may add attendance only to a session they are creating.';
  END IF;

  IF NEW.recorded_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Attendance recorder must match the signed-in account.';
  END IF;

  expected_year := CASE offering_year
    WHEN 1 THEN '১ম বর্ষ' WHEN 2 THEN '২য় বর্ষ'
    WHEN 3 THEN '৩য় বর্ষ' WHEN 4 THEN '৪র্থ বর্ষ' ELSE NULL
  END;

  SELECT student.session, student.semester
    INTO student_session, student_year
  FROM public.profiles AS student
  WHERE student.id = NEW.student_id
    AND student.role = 'student'
    AND student.status = 'active';

  IF student_session IS DISTINCT FROM offering_session
     OR student_year IS DISTINCT FROM expected_year THEN
    RAISE EXCEPTION 'Student does not belong to the selected course offering session and year.';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS attendance_records_guard_write ON public.attendance_records;
CREATE TRIGGER attendance_records_guard_write
  BEFORE INSERT OR UPDATE OR DELETE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.guard_attendance_record_write();

-- Direct INSERT is allowed only for authorized staff; the triggers above enforce
-- offering/cohort/creator constraints. UPDATE and DELETE remain administrator-only.
DROP POLICY IF EXISTS "Admins can insert attendance sessions" ON public.attendance_sessions;
CREATE POLICY "Staff can insert verified attendance sessions"
  ON public.attendance_sessions FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
    AND creator_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can insert attendance records" ON public.attendance_records;
CREATE POLICY "Staff can insert verified attendance records"
  ON public.attendance_records FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
    AND recorded_by = (SELECT auth.uid())
  );

-- Consolidate student-self, teacher-wide, and administrator reads into one
-- permissive SELECT policy. Multiple permissive policies for the same role and
-- command create avoidable policy overlap and complicate security auditing.
-- Teachers can cover colleagues' classes; students see only their own rows;
-- admins retain full read access. No UPDATE or DELETE privilege is added.
DROP POLICY IF EXISTS "Students can view their own attendance records"
  ON public.attendance_records;
DROP POLICY IF EXISTS "Teachers can view attendance records"
  ON public.attendance_records;
DROP POLICY IF EXISTS "Students, teachers, and admins can view attendance records"
  ON public.attendance_records;
CREATE POLICY "Students, teachers, and admins can view attendance records"
  ON public.attendance_records FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) = 'teacher'
    OR student_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

-- Replace the original RPC with a role-aware create/update path. Teachers can
-- create only; Department Admin and Super Admin may edit historical sessions.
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
  actor_role TEXT := public.current_user_role();
  saved_session_id UUID;
  record_count INTEGER;
  distinct_student_count INTEGER;
  existing_offering_id UUID;
  offering_session_name TEXT;
  offering_year SMALLINT;
  offering_year_label TEXT;
  canonical_course_title TEXT;
BEGIN
  IF auth.uid() IS NULL OR actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to manage attendance.';
  END IF;

  IF actor_role = 'teacher' AND p_session_id IS NOT NULL THEN
    RAISE EXCEPTION 'Teachers may submit new attendance only; historical records require Department Admin authorization.';
  END IF;

  IF p_class_date IS NULL OR p_course_id IS NULL
     OR NULLIF(trim(p_course_title), '') IS NULL
     OR NULLIF(trim(p_semester), '') IS NULL
     OR NULLIF(trim(p_start_time), '') IS NULL
     OR jsonb_typeof(p_records) <> 'array' THEN
    RAISE EXCEPTION 'Attendance session details and a records array are required.';
  END IF;

  IF p_course_offering_id IS NULL THEN
    RAISE EXCEPTION 'Select a verified course offering with its academic session and year.';
  END IF;

  SELECT academic_session.session_name, offering.year, course.title
    INTO offering_session_name, offering_year, canonical_course_title
  FROM public.course_offerings AS offering
  JOIN public.academic_sessions AS academic_session
    ON academic_session.id = offering.academic_session_id
  JOIN public.courses AS course ON course.id = offering.course_id
  WHERE offering.id = p_course_offering_id
    AND offering.course_id = p_course_id
    AND offering.is_active = TRUE
    AND academic_session.is_active = TRUE
    AND course.is_active = TRUE;

  IF offering_session_name IS NULL THEN
    RAISE EXCEPTION 'The selected course offering is inactive or does not match the selected course.';
  END IF;

  offering_year_label := CASE offering_year
    WHEN 1 THEN '১ম বর্ষ' WHEN 2 THEN '২য় বর্ষ'
    WHEN 3 THEN '৩য় বর্ষ' WHEN 4 THEN '৪র্থ বর্ষ' ELSE NULL
  END;

  IF p_course_title IS DISTINCT FROM canonical_course_title
     OR p_semester IS DISTINCT FROM offering_year_label THEN
    RAISE EXCEPTION 'Course title or academic year does not match the selected course offering.';
  END IF;

  IF p_session_id IS NOT NULL THEN
    SELECT course_offering_id INTO existing_offering_id
    FROM public.attendance_sessions WHERE id = p_session_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Attendance session was not found or cannot be updated.';
    END IF;
    IF existing_offering_id IS DISTINCT FROM p_course_offering_id THEN
      RAISE EXCEPTION 'The course offering of an existing attendance record cannot be changed.';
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
    LEFT JOIN public.profiles AS student
      ON student.id = (item->>'student_id')::UUID
     AND student.role = 'student'
     AND student.status = 'active'
     AND student.session = offering_session_name
     AND student.semester = offering_year_label
    WHERE student.id IS NULL
       OR COALESCE(item->>'status', '') NOT IN ('present', 'late', 'absent')
       OR length(COALESCE(item->>'note', '')) > 1000
  ) THEN
    RAISE EXCEPTION 'Attendance contains an invalid, inactive, or wrong-cohort student record.';
  END IF;

  IF p_session_id IS NULL THEN
    INSERT INTO public.attendance_sessions
      (class_date, course_id, course_title, semester, start_time, creator_id, late_credit_rule, course_offering_id)
    SELECT p_class_date, p_course_id, canonical_course_title, offering_year_label,
           trim(p_start_time), auth.uid(), settings.late_credit_weight, p_course_offering_id
    FROM public.attendance_settings AS settings
    ORDER BY settings.updated_at DESC LIMIT 1
    RETURNING id INTO saved_session_id;

    IF saved_session_id IS NULL THEN
      INSERT INTO public.attendance_sessions
        (class_date, course_id, course_title, semester, start_time, creator_id, late_credit_rule, course_offering_id)
      VALUES (p_class_date, p_course_id, canonical_course_title, offering_year_label,
              trim(p_start_time), auth.uid(), 0.50, p_course_offering_id)
      RETURNING id INTO saved_session_id;
    END IF;
  ELSE
    UPDATE public.attendance_sessions
    SET class_date = p_class_date, course_id = p_course_id,
        course_title = canonical_course_title, semester = offering_year_label,
        start_time = trim(p_start_time), course_offering_id = p_course_offering_id
    WHERE id = p_session_id
    RETURNING id INTO saved_session_id;

    IF saved_session_id IS NULL THEN
      RAISE EXCEPTION 'Attendance session was not found or cannot be updated.';
    END IF;

    DELETE FROM public.attendance_records WHERE session_id = saved_session_id;
  END IF;

  INSERT INTO public.attendance_records(session_id, student_id, status, recorded_by, note)
  SELECT saved_session_id, (item->>'student_id')::UUID, item->>'status',
         auth.uid(), NULLIF(item->>'note', '')
  FROM jsonb_array_elements(p_records) AS item;

  RETURN saved_session_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_attendance_session(UUID, DATE, UUID, TEXT, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_attendance_session(UUID, DATE, UUID, TEXT, TEXT, TEXT, JSONB, UUID)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.save_attendance_session(UUID, DATE, UUID, TEXT, TEXT, TEXT, JSONB, UUID)
  TO authenticated;

-- Append-only, restricted audit trail with full before/after row snapshots.
CREATE TABLE IF NOT EXISTS public.attendance_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  resource_type TEXT NOT NULL CHECK (resource_type IN ('attendance_session', 'attendance_record')),
  resource_id UUID NOT NULL,
  session_id UUID,
  before_data JSONB,
  after_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS attendance_audit_events_created_at_idx
  ON public.attendance_audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS attendance_audit_events_session_id_idx
  ON public.attendance_audit_events(session_id, created_at DESC);

ALTER TABLE public.attendance_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.attendance_audit_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.attendance_audit_events TO authenticated;
DROP POLICY IF EXISTS "Department admins can view attendance audit events"
  ON public.attendance_audit_events;
CREATE POLICY "Department admins can view attendance audit events"
  ON public.attendance_audit_events FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

CREATE OR REPLACE FUNCTION public.capture_attendance_audit_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  actor UUID := auth.uid();
  actor_label TEXT;
  actor_role TEXT;
  resource_uuid UUID;
  related_session UUID;
  before_snapshot JSONB;
  after_snapshot JSONB;
BEGIN
  IF actor IS NULL THEN
    actor_label := 'System';
    actor_role := 'system';
  ELSE
    SELECT profile.full_name INTO actor_label
    FROM public.profiles AS profile WHERE profile.id = actor;
    actor_label := COALESCE(actor_label, 'Unknown account');
    actor_role := COALESCE(public.current_user_role(), 'unknown');
  END IF;

  IF TG_TABLE_NAME = 'attendance_sessions' THEN
    resource_uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
    related_session := resource_uuid;
    before_snapshot := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END;
    after_snapshot := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END;
  ELSE
    resource_uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
    related_session := CASE WHEN TG_OP = 'DELETE' THEN OLD.session_id ELSE NEW.session_id END;
    before_snapshot := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END;
    after_snapshot := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END;
  END IF;

  INSERT INTO public.attendance_audit_events
    (actor_id, actor_name, actor_role, action, resource_type, resource_id,
     session_id, before_data, after_data)
  VALUES
    (actor, actor_label, actor_role, TG_OP,
     CASE WHEN TG_TABLE_NAME = 'attendance_sessions' THEN 'attendance_session' ELSE 'attendance_record' END,
     resource_uuid, related_session, before_snapshot, after_snapshot);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.capture_attendance_audit_event()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS attendance_sessions_audit ON public.attendance_sessions;
CREATE TRIGGER attendance_sessions_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.capture_attendance_audit_event();

DROP TRIGGER IF EXISTS attendance_records_audit ON public.attendance_records;
CREATE TRIGGER attendance_records_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.capture_attendance_audit_event();

REVOKE ALL ON FUNCTION public.guard_attendance_session_write()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_attendance_record_write()
  FROM PUBLIC, anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
