-- 020: Live homepage data, safe aggregate metrics, and Realtime publication.
-- Only aggregate student statistics are exposed; no profile fields are returned.

CREATE OR REPLACE FUNCTION public.get_public_portal_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT jsonb_build_object(
    'active_student_count', (
      SELECT count(*)::integer
      FROM public.profiles
      WHERE role = 'student' AND status = 'active'
    ),
    'course_count', (
      SELECT count(*)::integer FROM public.courses
    ),
    'completed_session_count', (
      SELECT count(*)::integer FROM public.attendance_sessions
    ),
    'head_of_department', (
      SELECT head_of_department
      FROM public.attendance_settings
      ORDER BY updated_at DESC
      LIMIT 1
    ),
    'min_attendance_threshold', (
      SELECT min_attendance_threshold
      FROM public.attendance_settings
      ORDER BY updated_at DESC
      LIMIT 1
    )
  );
$function$;

REVOKE ALL ON FUNCTION public.get_public_portal_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_portal_stats() TO anon, authenticated;

-- Supabase Realtime only publishes the selected content/summary tables.
-- Profiles are deliberately excluded to prevent broadcasting private user rows.
DO $publication$
DECLARE
  relation_name text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE EXCEPTION 'Supabase Realtime publication is missing.';
  END IF;

  FOREACH relation_name IN ARRAY ARRAY[
    'notices',
    'class_routines',
    'study_materials',
    'attendance_settings',
    'courses',
    'attendance_sessions'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = relation_name
    ) THEN
      EXECUTE format(
        'ALTER PUBLICATION supabase_realtime ADD TABLE public.%I',
        relation_name
      );
    END IF;
  END LOOP;
END
$publication$;
