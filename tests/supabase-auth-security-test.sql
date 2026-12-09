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
CREATE FUNCTION auth.role()
RETURNS text LANGUAGE sql STABLE
AS $fn$ SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), current_user) $fn$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id),
  full_name text NOT NULL,
  email text UNIQUE,
  department text DEFAULT 'দর্শন বিভাগ',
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
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin' AND p.status = 'active'
  );
$fn$;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_comments ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.notices TO anon, authenticated;
GRANT SELECT ON public.notice_comments TO anon, authenticated;

CREATE POLICY "self profile read" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid());
CREATE POLICY "self profile update" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Emulate the older overly broad policy; migration must replace it.
CREATE POLICY "Authenticated users can read comments on accessible notices"
  ON public.notice_comments FOR SELECT USING (true);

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

\i supabase/migrations/003_auth_security_baseline.sql

-- A new Auth user must receive a least-privilege pending student profile.
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES (
  '30000000-0000-0000-0000-000000000001',
  'new-student@example.test',
  '{"full_name":"Test Student","role":"admin","status":"active"}'
);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id='30000000-0000-0000-0000-000000000001'
      AND role='student' AND status='pending'
      AND full_name='Test Student'
  ) THEN
    RAISE EXCEPTION 'Auth profile creation / least privilege test failed';
  END IF;
END $$;

-- The authenticated user must not be able to self-promote.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',
  '30000000-0000-0000-0000-000000000001', false);
DO $block$
BEGIN
  IF auth.uid() IS DISTINCT FROM '30000000-0000-0000-0000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Test JWT subject was not set correctly';
  END IF;
END $block$;
DO $block$
BEGIN
  BEGIN
    UPDATE public.profiles SET role='admin'
    WHERE id='30000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'Self-promotion unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: self-promotion blocked';
  END;
END $block$;
RESET ROLE;

-- Anonymous readers must not see comments; authenticated users can see only
-- comments attached to published notices.
SET ROLE anon;
SELECT set_config('request.jwt.claim.role', 'anon', false);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.notice_comments;
  IF n <> 0 THEN
    RAISE EXCEPTION 'Anonymous comment visibility test failed: % rows', n;
  END IF;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', false);
SELECT set_config('request.jwt.claim.sub',
  '30000000-0000-0000-0000-000000000001', false);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.notice_comments;
  IF n <> 1 THEN
    RAISE EXCEPTION 'Authenticated published-comment visibility test failed: % rows', n;
  END IF;
END $$;
RESET ROLE;

\echo AUTH_SECURITY_MIGRATION_TEST=PASS
