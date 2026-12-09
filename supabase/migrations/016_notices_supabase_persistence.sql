-- 016: Activate Supabase-backed notice board and comments.
-- Existing RLS policies remain the authorization boundary; grants only expose
-- the operations those policies already constrain.

GRANT SELECT ON public.notices TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.notices TO authenticated;

GRANT SELECT ON public.notice_comments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.notice_comments TO authenticated;

-- Published-notice comments are publicly readable; draft comments remain
-- visible only to authorized administrators.
DROP POLICY IF EXISTS "Authenticated users can read comments on accessible notices"
  ON public.notice_comments;
DROP POLICY IF EXISTS "Public can read comments on published notices"
  ON public.notice_comments;
CREATE POLICY "Public can read comments on published notices"
  ON public.notice_comments
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.notices
      WHERE id = notice_comments.notice_id
        AND (publication_status = 'published' OR public.is_admin())
    )
  );

-- Never trust client-supplied author display names or role labels.
CREATE OR REPLACE FUNCTION public.set_notice_comment_author_metadata()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  profile_name TEXT;
  profile_role TEXT;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.author_id IS DISTINCT FROM OLD.author_id
       OR NEW.author_name IS DISTINCT FROM OLD.author_name
       OR NEW.author_role IS DISTINCT FROM OLD.author_role THEN
      RAISE EXCEPTION 'Comment author identity is immutable.';
    END IF;
    RETURN NEW;
  END IF;

  SELECT full_name, role
    INTO profile_name, profile_role
  FROM public.profiles
  WHERE id = auth.uid()
    AND status = 'active';

  IF profile_name IS NULL THEN
    RAISE EXCEPTION 'An active authenticated profile is required to comment.';
  END IF;

  NEW.author_id := auth.uid();
  NEW.author_name := profile_name;
  NEW.author_role := CASE
    WHEN profile_role IN ('department_admin', 'super_admin', 'admin') THEN 'admin'
    ELSE profile_role
  END;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS notice_comments_set_author_metadata
  ON public.notice_comments;
CREATE TRIGGER notice_comments_set_author_metadata
BEFORE INSERT OR UPDATE OF author_id, author_name, author_role
ON public.notice_comments
FOR EACH ROW
EXECUTE FUNCTION public.set_notice_comment_author_metadata();

REVOKE ALL ON FUNCTION public.set_notice_comment_author_metadata()
  FROM PUBLIC, anon, authenticated, service_role;
