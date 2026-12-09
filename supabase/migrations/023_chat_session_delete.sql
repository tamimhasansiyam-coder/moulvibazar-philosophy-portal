-- 023: Permanently delete a chat session and its messages with strict role/ownership checks.
-- A teacher may delete only sessions they created; department administrators may delete any session.
-- The operation is atomic and does not alter user accounts or unrelated records.
BEGIN;

CREATE OR REPLACE FUNCTION public.delete_chat_session(p_session_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_role text;
  session_owner uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required.';
  END IF;

  SELECT p.role
    INTO actor_role
  FROM public.profiles AS p
  WHERE p.id = auth.uid()
    AND p.status = 'active';

  IF actor_role IS NULL OR actor_role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'Only an active teacher or department administrator can delete a chat session.';
  END IF;

  SELECT s.teacher_id
    INTO session_owner
  FROM public.teacher_chat_sessions AS s
  WHERE s.id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The requested chat session does not exist.';
  END IF;

  IF actor_role = 'teacher' AND session_owner IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'A teacher may delete only a session they created.';
  END IF;

  -- Messages are explicitly removed first because production schema history
  -- does not guarantee a cascading session foreign key.
  DELETE FROM public.class_chat_messages
  WHERE session_id = p_session_id;

  DELETE FROM public.teacher_chat_sessions
  WHERE id = p_session_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_chat_session(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_chat_session(uuid) TO authenticated;

DO $verify$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.teacher_chat_sessions'::regclass) THEN
    RAISE EXCEPTION 'RLS must remain enabled on teacher_chat_sessions.';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.delete_chat_session(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated session-delete RPC permission is missing.';
  END IF;
  IF has_function_privilege('anon', 'public.delete_chat_session(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous session deletion must remain disabled.';
  END IF;
END
$verify$;

COMMIT;
