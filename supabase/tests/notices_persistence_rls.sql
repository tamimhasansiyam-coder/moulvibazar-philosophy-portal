-- Rollback-only RLS tests for Supabase-backed notices and comments (migration 016).
BEGIN;

DO $fixtures$
DECLARE
  admin_id UUID;
  student_id UUID;
BEGIN
  SELECT id INTO admin_id
  FROM public.profiles
  WHERE role = 'department_admin' AND status = 'active'
  LIMIT 1;

  SELECT id INTO student_id
  FROM public.profiles
  WHERE role = 'student' AND status = 'active'
  LIMIT 1;

  IF admin_id IS NULL OR student_id IS NULL THEN
    RAISE EXCEPTION 'Test prerequisites missing: active Department Admin and Student are required.';
  END IF;

  PERFORM set_config('test.department_admin_id', admin_id::TEXT, TRUE);
  PERFORM set_config('test.student_id', student_id::TEXT, TRUE);
END
$fixtures$;

-- An authenticated Department Admin creates one published and one draft notice.
SELECT set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT set_config('request.jwt.claim.sub', current_setting('test.department_admin_id'), TRUE);
SET LOCAL ROLE authenticated;

INSERT INTO public.notices
  (title, body, author_id, author_name, publication_status)
VALUES
  ('__NOTICE_RLS_PUBLISHED_016__', 'Rollback-only published notice test.',
   current_setting('test.department_admin_id')::UUID, 'Test Admin', 'published'),
  ('__NOTICE_RLS_DRAFT_016__', 'Rollback-only draft notice test.',
   current_setting('test.department_admin_id')::UUID, 'Test Admin', 'draft');

RESET ROLE;

-- Student sees published notices only, can comment, and cannot spoof author identity.
SELECT set_config('request.jwt.claim.sub', current_setting('test.student_id'), TRUE);
SET LOCAL ROLE authenticated;

DO $student_notice_tests$
DECLARE
  published_count INTEGER;
  draft_count INTEGER;
  student_id UUID := current_setting('test.student_id')::UUID;
  actual_name TEXT;
  actual_role TEXT;
  blocked BOOLEAN := FALSE;
BEGIN
  SELECT count(*) INTO published_count
  FROM public.notices WHERE title = '__NOTICE_RLS_PUBLISHED_016__';
  SELECT count(*) INTO draft_count
  FROM public.notices WHERE title = '__NOTICE_RLS_DRAFT_016__';

  IF published_count <> 1 OR draft_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Student notice visibility is incorrect (published %, draft %).',
      published_count, draft_count;
  END IF;

  INSERT INTO public.notice_comments
    (notice_id, author_id, author_name, author_role, comment_body)
  SELECT id, student_id, 'Forged Display Name', 'admin', 'Rollback-only student comment.'
  FROM public.notices
  WHERE title = '__NOTICE_RLS_PUBLISHED_016__';

  SELECT comment.author_name, comment.author_role
    INTO actual_name, actual_role
  FROM public.notice_comments comment
  JOIN public.notices notice ON notice.id = comment.notice_id
  WHERE notice.title = '__NOTICE_RLS_PUBLISHED_016__'
    AND comment.author_id = student_id;

  IF actual_name IS NULL OR actual_name = 'Forged Display Name' OR actual_role <> 'student' THEN
    RAISE EXCEPTION 'FAIL: Comment author identity was not derived from the authenticated profile.';
  END IF;

  BEGIN
    UPDATE public.notice_comments
    SET author_role = 'admin'
    WHERE author_id = student_id
      AND notice_id = (SELECT id FROM public.notices WHERE title = '__NOTICE_RLS_PUBLISHED_016__');
  EXCEPTION WHEN OTHERS THEN
    blocked := SQLERRM LIKE '%Comment author identity is immutable%';
  END;

  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Student could rewrite comment author identity.';
  END IF;

  blocked := FALSE;
  BEGIN
    INSERT INTO public.notices
      (title, body, author_id, author_name, publication_status)
    VALUES
      ('__NOTICE_RLS_STUDENT_WRITE_016__', 'Must be blocked.',
       student_id, 'Student', 'published');
  EXCEPTION WHEN OTHERS THEN
    blocked := TRUE;
  END;

  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Student could create a notice.';
  END IF;

  RAISE NOTICE 'PASS: Student sees published notices only, can comment, cannot create notices, and cannot forge comment author identity.';
END
$student_notice_tests$;

RESET ROLE;

-- Anonymous Visitor can read published notices/comments, but not drafts or write comments.
SELECT set_config('request.jwt.claim.sub', '', TRUE);
SELECT set_config('request.jwt.claim.role', 'anon', TRUE);
SET LOCAL ROLE anon;

DO $visitor_notice_tests$
DECLARE
  published_count INTEGER;
  draft_count INTEGER;
  comment_count INTEGER;
BEGIN
  SELECT count(*) INTO published_count
  FROM public.notices WHERE title = '__NOTICE_RLS_PUBLISHED_016__';
  SELECT count(*) INTO draft_count
  FROM public.notices WHERE title = '__NOTICE_RLS_DRAFT_016__';
  SELECT count(*) INTO comment_count
  FROM public.notice_comments comment
  JOIN public.notices notice ON notice.id = comment.notice_id
  WHERE notice.title = '__NOTICE_RLS_PUBLISHED_016__';

  IF published_count <> 1 OR draft_count <> 0 OR comment_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: Visitor published notice/comment visibility is incorrect.';
  END IF;

  IF has_table_privilege('anon', 'public.notice_comments', 'INSERT') THEN
    RAISE EXCEPTION 'FAIL: Visitor has comment INSERT privilege.';
  END IF;

  RAISE NOTICE 'PASS: Visitor can read published notices/comments, cannot read drafts, and has no comment INSERT privilege.';
END
$visitor_notice_tests$;

RESET ROLE;
ROLLBACK;
