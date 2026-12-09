-- 021: Publish Chat sessions and messages to Supabase Realtime.
-- Existing RLS policies and grants remain the authorization boundary.
-- No user rows, messages, sessions, or accounts are changed.

DO $publication$
DECLARE
  relation_name text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    RAISE EXCEPTION 'Supabase Realtime publication is missing.';
  END IF;

  FOREACH relation_name IN ARRAY ARRAY[
    'teacher_chat_sessions',
    'class_chat_messages',
    'teacher_directives'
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

DO $verification$
DECLARE
  relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY[
    'teacher_chat_sessions',
    'class_chat_messages',
    'teacher_directives'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = relation_name
    ) THEN
      RAISE EXCEPTION 'Realtime publication verification failed for %.', relation_name;
    END IF;
  END LOOP;

  IF NOT (
    SELECT bool_and(c.relrowsecurity)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('teacher_chat_sessions', 'class_chat_messages', 'teacher_directives')
  ) THEN
    RAISE EXCEPTION 'RLS must remain enabled on all published Chat tables.';
  END IF;

  IF has_table_privilege('anon', 'public.class_chat_messages', 'SELECT')
     OR has_table_privilege('anon', 'public.teacher_chat_sessions', 'SELECT')
     OR has_table_privilege('anon', 'public.teacher_directives', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous Chat table access must remain disabled.';
  END IF;
END
$verification$;
