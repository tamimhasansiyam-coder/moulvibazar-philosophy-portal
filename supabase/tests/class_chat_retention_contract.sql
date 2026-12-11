-- 036: Class Chat retention migration contract checks.
DO $test$
DECLARE
  created_at_type oid;
BEGIN
  SELECT atttypid
    INTO created_at_type
  FROM pg_attribute
  WHERE attrelid = 'public.class_chat_messages'::regclass
    AND attname = 'created_at'
    AND NOT attisdropped;

  IF created_at_type IS DISTINCT FROM 'timestamptz'::regtype THEN
    RAISE EXCEPTION 'created_at must be timestamptz.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_attrdef d
    JOIN pg_attribute a
      ON a.attrelid = d.adrelid
     AND a.attnum = d.adnum
    WHERE d.adrelid = 'public.class_chat_messages'::regclass
      AND a.attname = 'created_at'
      AND pg_get_expr(d.adbin, d.adrelid) = 'now()'
  ) THEN
    RAISE EXCEPTION 'New chat messages must default to now().';
  END IF;

  IF to_regprocedure('public.cleanup_expired_class_chat_messages()') IS NULL THEN
    RAISE EXCEPTION 'The bounded chat retention function is missing.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM cron.job
    WHERE jobname = 'class-chat-seven-day-retention'
      AND schedule = '* * * * *'
  ) THEN
    RAISE EXCEPTION 'The one-minute Class Chat retention schedule is missing.';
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
    RAISE EXCEPTION 'Client roles must not execute the retention function.';
  END IF;
END
$test$;
