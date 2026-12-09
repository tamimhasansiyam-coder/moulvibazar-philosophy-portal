-- Rollback-only role and identity regression tests for migration 019.
BEGIN;

DO $fixtures$
DECLARE
  teacher_id UUID;
  student_id UUID;
  admin_id UUID;
BEGIN
  SELECT id INTO teacher_id FROM public.profiles
  WHERE role = 'teacher' AND status = 'active' LIMIT 1;
  SELECT id INTO student_id FROM public.profiles
  WHERE role = 'student' AND status = 'active' LIMIT 1;
  SELECT id INTO admin_id FROM public.profiles
  WHERE role = 'department_admin' AND status = 'active' LIMIT 1;
  IF teacher_id IS NULL OR student_id IS NULL OR admin_id IS NULL THEN
    RAISE EXCEPTION 'Migration 019 tests require one active Teacher, Student and Department Admin.';
  END IF;
  PERFORM set_config('test.teacher_id', teacher_id::TEXT, TRUE);
  PERFORM set_config('test.student_id', student_id::TEXT, TRUE);
  PERFORM set_config('test.admin_id', admin_id::TEXT, TRUE);
END
$fixtures$;

-- Teacher creates a session; server overwrites forged teacher name.
SELECT set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT set_config('request.jwt.claim.sub', current_setting('test.teacher_id'), TRUE);
SET LOCAL ROLE authenticated;

INSERT INTO public.teacher_chat_sessions
  (title, topic, semester, teacher_id, teacher_name, is_active)
VALUES
  ('Migration 019 regression session', 'RLS and author metadata', 'Test semester',
   auth.uid(), 'FORGED TEACHER NAME', TRUE);

SELECT set_config(
  'test.session_id',
  (SELECT id::TEXT FROM public.teacher_chat_sessions
   WHERE teacher_id = auth.uid() AND title = 'Migration 019 regression session'
   ORDER BY opened_at DESC LIMIT 1),
  TRUE
);

DO $teacher_session_test$
DECLARE actual_name TEXT;
BEGIN
  SELECT teacher_name INTO actual_name
  FROM public.teacher_chat_sessions
  WHERE id = current_setting('test.session_id')::UUID;
  IF actual_name IS NULL OR actual_name = 'FORGED TEACHER NAME' THEN
    RAISE EXCEPTION 'FAIL: Session author identity was not server-derived.';
  END IF;
  RAISE NOTICE 'PASS: Teacher can create own session; creator identity is server-derived.';
END
$teacher_session_test$;

RESET ROLE;

-- Student can post only to a live session; sender identity is server-derived.
SELECT set_config('request.jwt.claim.sub', current_setting('test.student_id'), TRUE);
SET LOCAL ROLE authenticated;

INSERT INTO public.class_chat_messages
  (session_id, author_id, author_name, author_role, body)
VALUES
  (current_setting('test.session_id')::UUID, auth.uid(), 'FORGED STUDENT NAME', 'admin', 'Rollback-only student message');

DO $student_chat_test$
DECLARE actual_name TEXT; actual_role TEXT;
BEGIN
  SELECT author_name, author_role INTO actual_name, actual_role
  FROM public.class_chat_messages
  WHERE session_id = current_setting('test.session_id')::UUID
    AND body = 'Rollback-only student message';
  IF actual_name IS NULL OR actual_name = 'FORGED STUDENT NAME' OR actual_role <> 'student' THEN
    RAISE EXCEPTION 'FAIL: Chat sender metadata was not derived from the authenticated profile.';
  END IF;

  BEGIN
    INSERT INTO public.class_chat_messages
      (session_id, author_id, author_name, author_role, body)
    VALUES (NULL, auth.uid(), 'Student', 'student', 'Null session must be rejected');
    RAISE EXCEPTION 'FAIL: A null-session message was accepted.';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FAIL:%' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS: Student can post in live session; null-session bypass is blocked and sender metadata is immutable from client input.';
END
$student_chat_test$;

RESET ROLE;

-- Teacher closes their session. Student cannot post after closure.
SELECT set_config('request.jwt.claim.sub', current_setting('test.teacher_id'), TRUE);
SET LOCAL ROLE authenticated;
UPDATE public.teacher_chat_sessions SET is_active = FALSE
WHERE id = current_setting('test.session_id')::UUID;
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', current_setting('test.student_id'), TRUE);
SET LOCAL ROLE authenticated;

DO $closed_session_test$
DECLARE blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO public.class_chat_messages
      (session_id, author_id, author_name, author_role, body)
    VALUES (current_setting('test.session_id')::UUID, auth.uid(), 'Student', 'student', 'Closed session');
  EXCEPTION WHEN OTHERS THEN
    blocked := TRUE;
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'FAIL: Student posted to a closed session.';
  END IF;
  RAISE NOTICE 'PASS: Student cannot post after teacher closes the session.';
END
$closed_session_test$;

RESET ROLE;

-- Student creates private inquiry; teacher reply author is server-derived.
SELECT set_config('request.jwt.claim.sub', current_setting('test.student_id'), TRUE);
SET LOCAL ROLE authenticated;
INSERT INTO public.student_inquiries
  (student_id, student_name, roll_number, semester, subject, body)
VALUES (auth.uid(), 'FORGED STUDENT', '', 'Test semester',
        'Migration 019 test inquiry', 'Rollback-only inquiry');

SELECT set_config(
  'test.inquiry_id',
  (SELECT id::TEXT FROM public.student_inquiries
   WHERE student_id = auth.uid() AND subject = 'Migration 019 test inquiry'
   ORDER BY created_at DESC LIMIT 1),
  TRUE
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', current_setting('test.teacher_id'), TRUE);
SET LOCAL ROLE authenticated;
UPDATE public.student_inquiries
SET teacher_reply = 'Rollback-only teacher reply'
WHERE id = current_setting('test.inquiry_id')::UUID;

DO $inquiry_test$
DECLARE student_name_value TEXT; reply_name_value TEXT; inquiry_status TEXT;
BEGIN
  SELECT student_name, replied_by_name, status
  INTO student_name_value, reply_name_value, inquiry_status
  FROM public.student_inquiries
  WHERE id = current_setting('test.inquiry_id')::UUID;
  IF student_name_value = 'FORGED STUDENT' OR reply_name_value IS NULL OR inquiry_status <> 'replied' THEN
    RAISE EXCEPTION 'FAIL: Inquiry author or reply metadata was not secured.';
  END IF;
  RAISE NOTICE 'PASS: Student inquiry identity and teacher reply identity are server-derived.';
END
$inquiry_test$;

RESET ROLE;

-- Anonymous visitors receive no table privileges.
DO $visitor_grants$
BEGIN
  IF has_table_privilege('anon', 'public.class_chat_messages', 'SELECT')
     OR has_table_privilege('anon', 'public.teacher_chat_sessions', 'SELECT')
     OR has_table_privilege('anon', 'public.student_inquiries', 'SELECT')
     OR has_table_privilege('anon', 'public.teacher_directives', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL: Anonymous visitors have private academic communication access.';
  END IF;
  RAISE NOTICE 'PASS: Anonymous visitors cannot access private Chat, Sessions, Inquiries or Directives.';
END
$visitor_grants$;

ROLLBACK;
