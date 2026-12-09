-- 022: Secure editing and deletion controls for chat messages.
-- Existing message rows are preserved. Students can update/delete only their own messages.
BEGIN;

ALTER TABLE public.class_chat_messages
  ADD COLUMN IF NOT EXISTS edited_at timestamptz;

GRANT UPDATE ON TABLE public.class_chat_messages TO authenticated;

DROP POLICY IF EXISTS "Authors edit own chat messages" ON public.class_chat_messages;
CREATE POLICY "Authors edit own chat messages"
  ON public.class_chat_messages FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

CREATE OR REPLACE FUNCTION public.guard_chat_message_update()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NEW.author_id IS DISTINCT FROM OLD.author_id
     OR NEW.session_id IS DISTINCT FROM OLD.session_id
     OR NEW.author_name IS DISTINCT FROM OLD.author_name
     OR NEW.author_role IS DISTINCT FROM OLD.author_role THEN
    RAISE EXCEPTION 'Message ownership and sender identity cannot be changed.';
  END IF;
  IF length(trim(NEW.body)) = 0 OR length(NEW.body) > 1000 THEN
    RAISE EXCEPTION 'Message must contain 1 to 1000 characters.';
  END IF;
  IF NEW.body IS DISTINCT FROM OLD.body THEN
    NEW.edited_at := now();
  ELSE
    NEW.edited_at := OLD.edited_at;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS class_chat_messages_guard_update ON public.class_chat_messages;
CREATE TRIGGER class_chat_messages_guard_update
BEFORE UPDATE ON public.class_chat_messages
FOR EACH ROW EXECUTE FUNCTION public.guard_chat_message_update();

REVOKE ALL ON FUNCTION public.guard_chat_message_update() FROM PUBLIC, anon, authenticated, service_role;

DO $verify$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.class_chat_messages'::regclass) THEN
    RAISE EXCEPTION 'RLS must remain enabled on class_chat_messages.';
  END IF;
  IF NOT has_table_privilege('authenticated','public.class_chat_messages','UPDATE') THEN
    RAISE EXCEPTION 'Authenticated UPDATE grant missing.';
  END IF;
  IF has_table_privilege('anon','public.class_chat_messages','UPDATE') THEN
    RAISE EXCEPTION 'Anonymous UPDATE must remain disabled.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='class_chat_messages' AND policyname='Authors edit own chat messages') THEN
    RAISE EXCEPTION 'Own-message update policy missing.';
  END IF;
END
$verify$;

COMMIT;
