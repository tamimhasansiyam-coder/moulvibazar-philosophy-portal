\set ON_ERROR_STOP on

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  email text,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'student',
  status text NOT NULL DEFAULT 'pending'
);
CREATE TABLE public.notices (
  id uuid PRIMARY KEY,
  publication_status text NOT NULL
);
CREATE TABLE public.notice_comments (
  id uuid PRIMARY KEY,
  notice_id uuid NOT NULL REFERENCES public.notices(id),
  author_id uuid NOT NULL,
  comment_body text NOT NULL
);
CREATE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT false $$;

-- Emulate the already-existing production Auth registration trigger.
CREATE FUNCTION public.handle_new_auth_user()
RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Emulate the already-existing production profile role/status guard.
CREATE FUNCTION public.guard_profile_role_and_status_changes()
RETURNS trigger LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.uid() = OLD.id
     AND (NEW.role IS DISTINCT FROM OLD.role
          OR NEW.status IS DISTINCT FROM OLD.status) THEN
    RAISE EXCEPTION 'Users cannot change their own role or account status'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER profiles_guard_role_status
BEFORE UPDATE OF role, status ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_role_and_status_changes();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_comments ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.notices TO anon, authenticated;
GRANT SELECT ON public.notice_comments TO anon, authenticated;

CREATE POLICY "self profile read" ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "self profile update" ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

INSERT INTO public.notices VALUES
  ('10000000-0000-0000-0000-000000000001', 'published'),
  ('10000000-0000-0000-0000-000000000002', 'draft');
INSERT INTO public.notice_comments VALUES
  ('20000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001', 'published comment'),
  ('20000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000002',
   '30000000-0000-0000-0000-000000000001', 'draft comment');

CREATE POLICY "Authenticated users can read comments on accessible notices"
  ON public.notice_comments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.notices n
      WHERE n.id = notice_comments.notice_id
        AND (n.publication_status = 'published' OR public.is_admin())
    )
  );

\i supabase/migrations/003_auth_security_baseline.sql

-- The verification migration must not replace the existing trigger functions.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid='auth.users'::regclass
      AND tgname='on_auth_user_created'
      AND tgfoid='public.handle_new_auth_user()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'Existing Auth trigger was altered';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid='public.profiles'::regclass
      AND tgname='profiles_guard_role_status'
      AND tgfoid='public.guard_profile_role_and_status_changes()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'Existing profile guard was altered';
  END IF;
END $$;

-- Verify that the existing profile guard blocks self-promotion.
INSERT INTO public.profiles(id, full_name, role, status)
VALUES ('30000000-0000-0000-0000-000000000001', 'Test Student', 'student', 'pending');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',
  '30000000-0000-0000-0000-000000000001', false);
DO $block$
BEGIN
  BEGIN
    UPDATE public.profiles SET role='admin'
    WHERE id='30000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'Self-promotion unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: existing profile guard blocked self-promotion';
  END;
END $block$;
RESET ROLE;

-- Anonymous users cannot read comments; authenticated users see only published notices.
SET ROLE anon;
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.notice_comments;
  IF n <> 0 THEN RAISE EXCEPTION 'Anonymous comment visibility test failed: %', n; END IF;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',
  '30000000-0000-0000-0000-000000000001', false);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.notice_comments;
  IF n <> 1 THEN RAISE EXCEPTION 'Authenticated comment visibility test failed: %', n; END IF;
END $$;
RESET ROLE;

\echo AUTH_SECURITY_MIGRATION_TEST=PASS
