-- 018: Persist class routines and study materials in Supabase.
-- Browser-local demo records are intentionally not imported.
-- File URLs remain external links until a separately secured Storage workflow exists.

ALTER TABLE public.class_routines
  ADD COLUMN IF NOT EXISTS teacher_id UUID REFERENCES public.teachers(id) ON DELETE SET NULL;

GRANT SELECT ON public.class_routines, public.study_materials TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.class_routines, public.study_materials TO authenticated;

-- Keep creator/uploader identity server-derived and immutable.
CREATE OR REPLACE FUNCTION public.set_academic_content_author()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  profile_name TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an active Department Admin or designated Developer can manage academic content.';
  END IF;

  SELECT full_name INTO profile_name
  FROM public.profiles
  WHERE id = auth.uid() AND status = 'active';

  IF profile_name IS NULL THEN
    RAISE EXCEPTION 'An active authenticated profile is required.';
  END IF;

  IF TG_TABLE_NAME = 'class_routines' THEN
    IF TG_OP = 'UPDATE' AND NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Routine author identity is immutable.';
    END IF;
    NEW.author_id := CASE WHEN TG_OP = 'UPDATE' THEN OLD.author_id ELSE auth.uid() END;
  ELSIF TG_TABLE_NAME = 'study_materials' THEN
    IF TG_OP = 'UPDATE' AND (
      NEW.uploaded_by IS DISTINCT FROM OLD.uploaded_by
      OR NEW.uploader_name IS DISTINCT FROM OLD.uploader_name
    ) THEN
      RAISE EXCEPTION 'Material uploader identity is immutable.';
    END IF;
    NEW.uploaded_by := CASE WHEN TG_OP = 'UPDATE' THEN OLD.uploaded_by ELSE auth.uid() END;
    NEW.uploader_name := CASE WHEN TG_OP = 'UPDATE' THEN OLD.uploader_name ELSE profile_name END;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS class_routines_set_author ON public.class_routines;
CREATE TRIGGER class_routines_set_author
BEFORE INSERT OR UPDATE OF author_id ON public.class_routines
FOR EACH ROW EXECUTE FUNCTION public.set_academic_content_author();

DROP TRIGGER IF EXISTS study_materials_set_uploader ON public.study_materials;
CREATE TRIGGER study_materials_set_uploader
BEFORE INSERT OR UPDATE OF uploaded_by, uploader_name ON public.study_materials
FOR EACH ROW EXECUTE FUNCTION public.set_academic_content_author();

REVOKE ALL ON FUNCTION public.set_academic_content_author()
  FROM PUBLIC, anon, authenticated, service_role;

-- Preserve existing publication visibility policies while making the write
-- grants usable only through the existing is_admin()-guarded RLS policies.
