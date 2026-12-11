-- 036: Seven-day retention for Class Chat messages.
-- New message timestamps are stored as true timestamptz values.
-- A bounded cleanup batch runs every minute; old messages are removed permanently.

BEGIN;

ALTER TABLE public.class_chat_messages
  ALTER COLUMN created_at SET DEFAULT now();

CREATE OR REPLACE FUNCTION public.cleanup_expired_class_chat_messages()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM public.class_chat_messages
  WHERE id IN (
    SELECT id
    FROM public.class_chat_messages
    WHERE created_at < now() - interval '7 days'
    ORDER BY created_at ASC
    LIMIT 500
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.cleanup_expired_class_chat_messages()
  FROM PUBLIC, anon, authenticated, service_role;

-- Supabase Cron uses pg_cron. The same named job is replaced on re-run.
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres;

SELECT cron.schedule(
  'class-chat-seven-day-retention',
  '* * * * *',
  'SELECT public.cleanup_expired_class_chat_messages();'
);

DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_attribute
    WHERE attrelid = 'public.class_chat_messages'::regclass
      AND attname = 'created_at'
      AND atttypid = 'timestamptz'::regtype
      AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'Class Chat created_at must remain timestamptz.';
  END IF;

  IF NOT has_function_privilege(
    'postgres',
    'public.cleanup_expired_class_chat_messages()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Postgres must be able to execute the retention function.';
  END IF;

  IF has_function_privilege(
    'authenticated',
    'public.cleanup_expired_class_chat_messages()',
    'EXECUTE'
  ) OR has_function_privilege(
    'anon',
    'public.cleanup_expired_class_chat_messages()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'The retention function must not be callable by client roles.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM cron.job
    WHERE jobname = 'class-chat-seven-day-retention'
      AND command = 'SELECT public.cleanup_expired_class_chat_messages();'
  ) THEN
    RAISE EXCEPTION 'The Class Chat retention cron job was not scheduled.';
  END IF;
END
$verify$;

COMMIT;
