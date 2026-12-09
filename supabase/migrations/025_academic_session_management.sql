-- 025: Centralized National University academic session catalog.
-- Session removal is blocked while referenced by academic records.

BEGIN;

CREATE TABLE IF NOT EXISTS public.academic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_name TEXT NOT NULL UNIQUE CHECK (length(trim(session_name)) BETWEEN 4 AND 40),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.academic_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view active academic sessions" ON public.academic_sessions;
CREATE POLICY "Authenticated users can view active academic sessions"
ON public.academic_sessions FOR SELECT TO authenticated
USING (is_active = true OR EXISTS (
  SELECT 1 FROM public.profiles p
  WHERE p.id = auth.uid() AND p.status = 'active'
    AND p.role IN ('teacher', 'department_admin', 'super_admin')
));

REVOKE ALL ON public.academic_sessions FROM PUBLIC, anon;
GRANT SELECT ON public.academic_sessions TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.academic_sessions FROM authenticated;

CREATE OR REPLACE FUNCTION public.manage_academic_session(
  p_action TEXT,
  p_session_id UUID DEFAULT NULL,
  p_session_name TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_role TEXT;
  saved_id UUID;
  old_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'A signed-in account is required.'; END IF;

  SELECT role INTO actor_role FROM public.profiles
  WHERE id = auth.uid() AND status = 'active';

  IF actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'Only active teachers and department administrators can manage sessions.';
  END IF;

  IF p_action = 'save' THEN
    IF NULLIF(trim(p_session_name), '') IS NULL
       OR length(trim(p_session_name)) < 4 OR length(trim(p_session_name)) > 40 THEN
      RAISE EXCEPTION 'Enter a valid academic session, e.g. 2023-2024.';
    END IF;

    IF p_session_id IS NULL THEN
      INSERT INTO public.academic_sessions(session_name, created_by, updated_by)
      VALUES (trim(p_session_name), auth.uid(), auth.uid())
      RETURNING id INTO saved_id;
    ELSE
      SELECT session_name INTO old_name FROM public.academic_sessions WHERE id = p_session_id FOR UPDATE;
      IF old_name IS NULL THEN RAISE EXCEPTION 'Session not found.'; END IF;

      UPDATE public.academic_sessions
      SET session_name = trim(p_session_name), updated_by = auth.uid(), updated_at = now()
      WHERE id = p_session_id RETURNING id INTO saved_id;

      IF old_name <> trim(p_session_name) THEN
        UPDATE public.profiles SET session = trim(p_session_name), updated_at = now()
          WHERE session = old_name;
        UPDATE public.courses SET semester = trim(p_session_name), updated_at = now(), updated_by = auth.uid()
          WHERE semester = old_name;
        UPDATE public.class_routines SET semester = trim(p_session_name), updated_at = now()
          WHERE semester = old_name;
        UPDATE public.study_materials SET semester = trim(p_session_name), updated_at = now()
          WHERE semester = old_name;
      END IF;
    END IF;
  ELSIF p_action IN ('archive', 'restore') THEN
    SELECT session_name INTO old_name FROM public.academic_sessions WHERE id = p_session_id;
    UPDATE public.academic_sessions
    SET is_active = (p_action = 'restore'), updated_by = auth.uid(), updated_at = now()
    WHERE id = p_session_id RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN RAISE EXCEPTION 'Session not found.'; END IF;
  ELSIF p_action = 'delete' THEN
    SELECT session_name INTO old_name FROM public.academic_sessions WHERE id = p_session_id;
    IF old_name IS NULL THEN RAISE EXCEPTION 'Session not found.'; END IF;

    IF EXISTS (SELECT 1 FROM public.profiles WHERE session = old_name)
       OR EXISTS (SELECT 1 FROM public.courses WHERE semester = old_name)
       OR EXISTS (SELECT 1 FROM public.class_routines WHERE semester = old_name)
       OR EXISTS (SELECT 1 FROM public.study_materials WHERE semester = old_name) THEN
      RAISE EXCEPTION 'This session is linked to academic records. Archive it instead; records were preserved.';
    END IF;

    DELETE FROM public.academic_sessions WHERE id = p_session_id;
    saved_id := p_session_id;
  ELSE
    RAISE EXCEPTION 'Unsupported session action.';
  END IF;

  INSERT INTO public.audit_logs(actor_id, actor_name, action, resource_type, resource_id, details)
  SELECT auth.uid(), p.full_name, p_action, 'academic_session', saved_id::text,
    jsonb_build_object('session_name', COALESCE(p_session_name, old_name))::text
  FROM public.profiles p WHERE p.id = auth.uid();

  RETURN saved_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.manage_academic_session(TEXT, UUID, TEXT)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_academic_session(TEXT, UUID, TEXT) TO authenticated;

COMMIT;
