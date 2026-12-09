-- 024: Centralized, role-controlled course catalog.
-- Existing courses are preserved; historical academic records are never cascaded away.

BEGIN;

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Course codes are referenced by routines and study materials; duplicates make those links ambiguous.
DO $check_codes$
BEGIN
  IF EXISTS (
    SELECT upper(trim(code))
    FROM public.courses
    GROUP BY upper(trim(code))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate course codes exist. Resolve them before applying Migration 024.';
  END IF;
END;
$check_codes$;

CREATE UNIQUE INDEX IF NOT EXISTS courses_normalized_code_uidx
  ON public.courses (upper(trim(code)));

-- Attendance history must survive course removal. Keep the nullable course reference.
DO $$
DECLARE fk_name text;
BEGIN
  SELECT con.conname INTO fk_name
  FROM pg_constraint con
  WHERE con.conrelid = 'public.attendance_sessions'::regclass
    AND con.contype = 'f'
    AND con.confrelid = 'public.courses'::regclass
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.attendance_sessions DROP CONSTRAINT %I', fk_name);
  END IF;

  ALTER TABLE public.attendance_sessions
    ADD CONSTRAINT attendance_sessions_course_id_fkey
    FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE SET NULL;
END $$;

DROP POLICY IF EXISTS "Admins can manage courses" ON public.courses;
DROP POLICY IF EXISTS "Anyone can view courses" ON public.courses;
DROP POLICY IF EXISTS "Anyone can view active courses" ON public.courses;
DROP POLICY IF EXISTS "Active staff can manage courses" ON public.courses;

CREATE POLICY "Anyone can view active courses"
ON public.courses
FOR SELECT
TO anon, authenticated
USING (is_active = true);

REVOKE INSERT, UPDATE, DELETE ON public.courses FROM PUBLIC, anon, authenticated;

CREATE POLICY "Active staff can manage courses"
ON public.courses
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'active'
      AND p.role IN ('teacher', 'department_admin', 'super_admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'active'
      AND p.role IN ('teacher', 'department_admin', 'super_admin')
  )
);

CREATE OR REPLACE FUNCTION public.manage_course_catalog(
  p_action TEXT,
  p_course_id UUID DEFAULT NULL,
  p_code TEXT DEFAULT NULL,
  p_title TEXT DEFAULT NULL,
  p_semester TEXT DEFAULT NULL,
  p_credits NUMERIC DEFAULT 3.0
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_role TEXT;
  saved_id UUID;
  existing_code TEXT;
  existing_title TEXT;
  existing_semester TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required.';
  END IF;

  SELECT role INTO actor_role
  FROM public.profiles
  WHERE id = auth.uid() AND status = 'active';

  IF actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'Only active teachers and department administrators can manage courses.';
  END IF;

  IF p_action = 'save' THEN
    IF NULLIF(trim(p_code), '') IS NULL
       OR NULLIF(trim(p_title), '') IS NULL
       OR NULLIF(trim(p_semester), '') IS NULL
       OR p_credits IS NULL OR p_credits < 0 OR p_credits > 99 THEN
      RAISE EXCEPTION 'Course code, title, session/semester and valid credits are required.';
    END IF;

    IF p_course_id IS NULL THEN
      INSERT INTO public.courses(code, title, semester, credits)
      VALUES (upper(trim(p_code)), trim(p_title), trim(p_semester), p_credits)
      RETURNING id INTO saved_id;
    ELSE
      SELECT code, title, semester
        INTO existing_code, existing_title, existing_semester
      FROM public.courses
      WHERE id = p_course_id
      FOR UPDATE;

      IF existing_code IS NULL THEN
        RAISE EXCEPTION 'Course not found.';
      END IF;

      IF (existing_code IS DISTINCT FROM upper(trim(p_code))
          OR existing_title IS DISTINCT FROM trim(p_title)
          OR existing_semester IS DISTINCT FROM trim(p_semester))
         AND (
           EXISTS (SELECT 1 FROM public.attendance_sessions WHERE course_id = p_course_id)
           OR EXISTS (SELECT 1 FROM public.class_routines WHERE course_code = existing_code)
           OR EXISTS (SELECT 1 FROM public.study_materials WHERE course_code = existing_code)
         ) THEN
        RAISE EXCEPTION 'This course has linked academic records. Archive it and create a new course instead of changing its code, title, or session; historical records were preserved.';
      END IF;

      UPDATE public.courses
      SET code = upper(trim(p_code)),
          title = trim(p_title),
          semester = trim(p_semester),
          credits = p_credits,
          updated_at = now()
      WHERE id = p_course_id
      RETURNING id INTO saved_id;

      IF saved_id IS NULL THEN
        RAISE EXCEPTION 'Course not found.';
      END IF;
    END IF;

    INSERT INTO public.audit_logs(actor_id, actor_name, action, resource_type, resource_id, details)
    SELECT auth.uid(), p.full_name,
      CASE WHEN p_course_id IS NULL THEN 'create' ELSE 'update' END,
      'course', saved_id::text,
      jsonb_build_object('code', upper(trim(p_code)), 'title', trim(p_title), 'semester', trim(p_semester))::text
    FROM public.profiles p WHERE p.id = auth.uid();

    RETURN saved_id;
  ELSIF p_action = 'archive' THEN
    SELECT code INTO existing_code FROM public.courses WHERE id = p_course_id FOR UPDATE;
    IF existing_code IS NULL THEN RAISE EXCEPTION 'Course not found.'; END IF;
    UPDATE public.courses SET is_active = false, updated_at = now()
    WHERE id = p_course_id RETURNING id INTO saved_id;
  ELSIF p_action = 'restore' THEN
    SELECT code INTO existing_code FROM public.courses WHERE id = p_course_id FOR UPDATE;
    IF existing_code IS NULL THEN RAISE EXCEPTION 'Course not found.'; END IF;
    UPDATE public.courses SET is_active = true, updated_at = now()
    WHERE id = p_course_id RETURNING id INTO saved_id;
  ELSIF p_action = 'delete' THEN
    SELECT code INTO existing_code FROM public.courses WHERE id = p_course_id;
    IF existing_code IS NULL THEN RAISE EXCEPTION 'Course not found.'; END IF;

    IF EXISTS (SELECT 1 FROM public.attendance_sessions WHERE course_id = p_course_id)
       OR EXISTS (SELECT 1 FROM public.class_routines WHERE course_code = existing_code)
       OR EXISTS (SELECT 1 FROM public.study_materials WHERE course_code = existing_code) THEN
      RAISE EXCEPTION 'This course has academic history. Archive it instead of deleting it.';
    END IF;

    DELETE FROM public.courses WHERE id = p_course_id;
    saved_id := p_course_id;
  ELSE
    RAISE EXCEPTION 'Unsupported course action.';
  END IF;

  INSERT INTO public.audit_logs(actor_id, actor_name, action, resource_type, resource_id, details)
  SELECT auth.uid(), p.full_name, p_action, 'course', saved_id::text,
    jsonb_build_object('course_code', existing_code)::text
  FROM public.profiles p WHERE p.id = auth.uid();

  RETURN saved_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.manage_course_catalog(TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_course_catalog(TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC)
  TO authenticated;

COMMIT;
