-- 026: Normalize course offerings across National University admission sessions.
-- A course is a catalog item; an offering binds it to one admission session and year.
-- Legacy academic rows are intentionally retained with nullable offering_id until
-- a human verifies their session/year. No historical rows are guessed or rewritten.

BEGIN;

CREATE TABLE IF NOT EXISTS public.course_offerings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE RESTRICT,
  year SMALLINT NOT NULL CHECK (year BETWEEN 1 AND 4),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT course_offerings_course_session_year_key
    UNIQUE (course_id, academic_session_id, year)
);

ALTER TABLE public.attendance_sessions
  ADD COLUMN IF NOT EXISTS course_offering_id UUID;
ALTER TABLE public.class_routines
  ADD COLUMN IF NOT EXISTS course_offering_id UUID;
ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS course_offering_id UUID;

DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.attendance_sessions'::regclass AND conname = 'attendance_sessions_course_offering_id_fkey') THEN
    ALTER TABLE public.attendance_sessions
      ADD CONSTRAINT attendance_sessions_course_offering_id_fkey
      FOREIGN KEY (course_offering_id) REFERENCES public.course_offerings(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.class_routines'::regclass AND conname = 'class_routines_course_offering_id_fkey') THEN
    ALTER TABLE public.class_routines
      ADD CONSTRAINT class_routines_course_offering_id_fkey
      FOREIGN KEY (course_offering_id) REFERENCES public.course_offerings(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.study_materials'::regclass AND conname = 'study_materials_course_offering_id_fkey') THEN
    ALTER TABLE public.study_materials
      ADD CONSTRAINT study_materials_course_offering_id_fkey
      FOREIGN KEY (course_offering_id) REFERENCES public.course_offerings(id) ON DELETE RESTRICT;
  END IF;
END
$constraints$;

CREATE INDEX IF NOT EXISTS course_offerings_session_year_idx
  ON public.course_offerings(academic_session_id, year, is_active);
CREATE INDEX IF NOT EXISTS attendance_sessions_offering_date_idx
  ON public.attendance_sessions(course_offering_id, class_date DESC);
CREATE INDEX IF NOT EXISTS class_routines_offering_idx
  ON public.class_routines(course_offering_id);
CREATE INDEX IF NOT EXISTS study_materials_offering_idx
  ON public.study_materials(course_offering_id);

ALTER TABLE public.course_offerings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.course_offerings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.course_offerings TO anon, authenticated;

DROP POLICY IF EXISTS "Public and staff can view course offerings" ON public.course_offerings;
CREATE POLICY "Public and staff can view course offerings"
ON public.course_offerings FOR SELECT TO anon, authenticated
USING (
  (is_active = true AND EXISTS (SELECT 1 FROM public.academic_sessions s WHERE s.id = academic_session_id AND s.is_active = true)
    AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.is_active = true)) OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.status = 'active'
      AND p.role IN ('teacher', 'department_admin', 'super_admin')
  )
);


-- Enforce active session/offering and course identity on all new academic records.
-- NULL offering_id remains valid only for preserved legacy rows.
CREATE OR REPLACE FUNCTION public.validate_academic_course_offering()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $trigger$
DECLARE
  offering_course_id UUID;
  offering_code TEXT;
  offering_session TEXT;
  offering_year SMALLINT;
  offering_active BOOLEAN;
  session_active BOOLEAN;
  course_active BOOLEAN;
BEGIN
  IF NEW.course_offering_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT co.course_id, c.code, s.session_name, co.year, co.is_active, s.is_active, c.is_active
    INTO offering_course_id, offering_code, offering_session, offering_year, offering_active, session_active, course_active
  FROM public.course_offerings co
  JOIN public.courses c ON c.id = co.course_id
  JOIN public.academic_sessions s ON s.id = co.academic_session_id
  WHERE co.id = NEW.course_offering_id;

  IF offering_course_id IS NULL OR NOT offering_active OR NOT session_active OR NOT course_active THEN
    RAISE EXCEPTION 'The selected course offering or academic session is inactive or unavailable.';
  END IF;

  IF TG_TABLE_NAME = 'attendance_sessions' THEN
    IF NEW.course_id IS DISTINCT FROM offering_course_id
       OR NEW.semester IS DISTINCT FROM (CASE offering_year WHEN 1 THEN '১ম বর্ষ' WHEN 2 THEN '২য় বর্ষ' WHEN 3 THEN '৩য় বর্ষ' ELSE '৪র্থ বর্ষ' END) THEN
      RAISE EXCEPTION 'Attendance course and year must match the selected course offering.';
    END IF;
  ELSIF TG_TABLE_NAME = 'class_routines' OR TG_TABLE_NAME = 'study_materials' THEN
    IF upper(trim(NEW.course_code)) IS DISTINCT FROM upper(trim(offering_code))
       OR NEW.semester IS DISTINCT FROM offering_session THEN
      RAISE EXCEPTION 'Course code and session must match the selected course offering.';
    END IF;
  END IF;
  RETURN NEW;
END;
$trigger$;

DROP TRIGGER IF EXISTS attendance_sessions_validate_offering ON public.attendance_sessions;
CREATE TRIGGER attendance_sessions_validate_offering
BEFORE INSERT OR UPDATE OF course_offering_id, course_id, semester ON public.attendance_sessions
FOR EACH ROW EXECUTE FUNCTION public.validate_academic_course_offering();

DROP TRIGGER IF EXISTS class_routines_validate_offering ON public.class_routines;
CREATE TRIGGER class_routines_validate_offering
BEFORE INSERT OR UPDATE OF course_offering_id, course_code, semester ON public.class_routines
FOR EACH ROW EXECUTE FUNCTION public.validate_academic_course_offering();

DROP TRIGGER IF EXISTS study_materials_validate_offering ON public.study_materials;
CREATE TRIGGER study_materials_validate_offering
BEFORE INSERT OR UPDATE OF course_offering_id, course_code, semester ON public.study_materials
FOR EACH ROW EXECUTE FUNCTION public.validate_academic_course_offering();


-- Prevent deletion of catalog/session parents while offerings still reference them.
CREATE OR REPLACE FUNCTION public.guard_academic_catalog_parent_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $guard$
BEGIN
  IF TG_TABLE_NAME = 'courses' AND EXISTS (
    SELECT 1 FROM public.course_offerings WHERE course_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'This catalog course has session/year offerings. Archive the course instead of deleting it.';
  ELSIF TG_TABLE_NAME = 'academic_sessions' AND EXISTS (
    SELECT 1 FROM public.course_offerings WHERE academic_session_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'This academic session has course offerings. Archive the session instead of deleting it.';
  END IF;
  RETURN OLD;
END;
$guard$;

DROP TRIGGER IF EXISTS courses_guard_offering_delete ON public.courses;
CREATE TRIGGER courses_guard_offering_delete
BEFORE DELETE ON public.courses
FOR EACH ROW EXECUTE FUNCTION public.guard_academic_catalog_parent_delete();

DROP TRIGGER IF EXISTS academic_sessions_guard_offering_delete ON public.academic_sessions;
CREATE TRIGGER academic_sessions_guard_offering_delete
BEFORE DELETE ON public.academic_sessions
FOR EACH ROW EXECUTE FUNCTION public.guard_academic_catalog_parent_delete();

-- Once a course has offerings, its identity is immutable; archive it and create a new catalog item.
CREATE OR REPLACE FUNCTION public.guard_course_offering_identity_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $identity$
BEGIN
  IF (NEW.code IS DISTINCT FROM OLD.code OR NEW.title IS DISTINCT FROM OLD.title)
     AND EXISTS (SELECT 1 FROM public.course_offerings WHERE course_id = OLD.id) THEN
    RAISE EXCEPTION 'This course already has session/year offerings. Its code and title are locked to preserve academic history.';
  END IF;
  RETURN NEW;
END;
$identity$;

DROP TRIGGER IF EXISTS courses_guard_offering_identity ON public.courses;
CREATE TRIGGER courses_guard_offering_identity
BEFORE UPDATE OF code, title ON public.courses
FOR EACH ROW EXECUTE FUNCTION public.guard_course_offering_identity_update();

CREATE OR REPLACE FUNCTION public.manage_course_offering(
  p_action TEXT,
  p_offering_id UUID DEFAULT NULL,
  p_course_id UUID DEFAULT NULL,
  p_academic_session_id UUID DEFAULT NULL,
  p_year SMALLINT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_role TEXT;
  saved_id UUID;
  old_course_id UUID;
  old_session_id UUID;
  old_year SMALLINT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'A signed-in account is required.'; END IF;

  SELECT role INTO actor_role FROM public.profiles
  WHERE id = auth.uid() AND status = 'active';

  IF actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'Only active teachers and department administrators can manage course offerings.';
  END IF;

  IF p_action = 'save' THEN
    IF p_course_id IS NULL OR p_academic_session_id IS NULL OR p_year IS NULL OR p_year NOT BETWEEN 1 AND 4 THEN
      RAISE EXCEPTION 'Course, academic session, and a valid year (1-4) are required.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.courses WHERE id = p_course_id AND is_active = true) THEN
      RAISE EXCEPTION 'An active catalog course is required.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.academic_sessions WHERE id = p_academic_session_id AND is_active = true) THEN
      RAISE EXCEPTION 'An active academic session is required.';
    END IF;

    IF p_offering_id IS NULL THEN
      INSERT INTO public.course_offerings(course_id, academic_session_id, year)
      VALUES (p_course_id, p_academic_session_id, p_year)
      RETURNING id INTO saved_id;
    ELSE
      SELECT course_id, academic_session_id, year
      INTO old_course_id, old_session_id, old_year
      FROM public.course_offerings WHERE id = p_offering_id FOR UPDATE;
      IF old_course_id IS NULL THEN RAISE EXCEPTION 'Course offering not found.'; END IF;
      IF (old_course_id, old_session_id, old_year)
           IS DISTINCT FROM (p_course_id, p_academic_session_id, p_year)
         AND (
           EXISTS (SELECT 1 FROM public.attendance_sessions WHERE course_offering_id = p_offering_id)
           OR EXISTS (SELECT 1 FROM public.class_routines WHERE course_offering_id = p_offering_id)
           OR EXISTS (SELECT 1 FROM public.study_materials WHERE course_offering_id = p_offering_id)
         ) THEN
        RAISE EXCEPTION 'This offering has linked academic records. Archive it and create a new offering instead.';
      END IF;
      UPDATE public.course_offerings
      SET course_id = p_course_id, academic_session_id = p_academic_session_id,
          year = p_year, updated_at = now()
      WHERE id = p_offering_id
      RETURNING id INTO saved_id;
    END IF;
  ELSIF p_action IN ('archive', 'restore') THEN
    SELECT course_id, academic_session_id, year
      INTO old_course_id, old_session_id, old_year
    FROM public.course_offerings WHERE id = p_offering_id FOR UPDATE;
    IF old_course_id IS NULL THEN RAISE EXCEPTION 'Course offering not found.'; END IF;
    IF p_action = 'restore' AND NOT EXISTS (
      SELECT 1 FROM public.course_offerings o
      JOIN public.courses c ON c.id = o.course_id
      JOIN public.academic_sessions s ON s.id = o.academic_session_id
      WHERE o.id = p_offering_id AND c.is_active = true AND s.is_active = true
    ) THEN
      RAISE EXCEPTION 'Restore the catalog course and academic session before restoring this offering.';
    END IF;
    UPDATE public.course_offerings
    SET is_active = (p_action = 'restore'), updated_at = now()
    WHERE id = p_offering_id
    RETURNING id INTO saved_id;
  ELSIF p_action = 'delete' THEN
    SELECT course_id, academic_session_id, year
      INTO old_course_id, old_session_id, old_year
    FROM public.course_offerings WHERE id = p_offering_id FOR UPDATE;
    IF old_course_id IS NULL THEN RAISE EXCEPTION 'Course offering not found.'; END IF;
    IF EXISTS (SELECT 1 FROM public.attendance_sessions WHERE course_offering_id = p_offering_id)
       OR EXISTS (SELECT 1 FROM public.class_routines WHERE course_offering_id = p_offering_id)
       OR EXISTS (SELECT 1 FROM public.study_materials WHERE course_offering_id = p_offering_id) THEN
      RAISE EXCEPTION 'This offering has linked academic records. Archive it instead.';
    END IF;
    DELETE FROM public.course_offerings WHERE id = p_offering_id RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN RAISE EXCEPTION 'Course offering not found.'; END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported course offering action.';
  END IF;

  INSERT INTO public.audit_logs(actor_id, actor_name, action, resource_type, resource_id, details)
  SELECT auth.uid(), p.full_name, p_action, 'course_offering', saved_id::text,
    jsonb_build_object('course_id', COALESCE(p_course_id, old_course_id),
      'academic_session_id', COALESCE(p_academic_session_id, old_session_id),
      'year', COALESCE(p_year, old_year))::text
  FROM public.profiles p WHERE p.id = auth.uid();

  RETURN saved_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.manage_course_offering(TEXT, UUID, UUID, UUID, SMALLINT)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_course_offering(TEXT, UUID, UUID, UUID, SMALLINT)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
