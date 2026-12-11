-- 037: Remove direct API EXECUTE access from trigger functions and anonymous
-- access from role helpers. Trigger execution itself does not require the
-- invoking API role to have EXECUTE on the trigger function.
--
-- Also include orphaned RETURNS trigger functions: they are not currently
-- bound to a trigger, but must not remain callable through API roles.
--
-- This migration intentionally does not change table grants, RLS policies,
-- function bodies, or authenticated RPC contracts.

BEGIN;

DO $role_helpers$
DECLARE
  v_function record;
BEGIN
  FOR v_function IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = ANY (ARRAY[
        'current_user_role',
        'is_active_admin',
        'is_admin'
      ]::text[])
      AND p.prokind = 'f'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', v_function.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_function.signature);
  END LOOP;
END;
$role_helpers$;

DO $trigger_functions$
DECLARE
  v_function record;
BEGIN
  FOR v_function IN
    SELECT DISTINCT p.oid::regprocedure AS signature
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND (
        p.prorettype = 'trigger'::regtype
        OR EXISTS (
          SELECT 1
          FROM pg_trigger AS t
          WHERE t.tgfoid = p.oid
            AND NOT t.tgisinternal
        )
      )
  LOOP
    EXECUTE format(
      'REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role',
      v_function.signature
    );
  END LOOP;
END;
$trigger_functions$;

DO $verify$
DECLARE
  v_function record;
BEGIN
  IF to_regprocedure('public.get_public_portal_stats()') IS NOT NULL
     AND NOT has_function_privilege('anon', 'public.get_public_portal_stats()', 'EXECUTE') THEN
    RAISE EXCEPTION 'The public portal statistics RPC must remain executable by anon.';
  END IF;

  IF to_regprocedure('public.current_user_role()') IS NOT NULL
     AND (
       has_function_privilege('anon', 'public.current_user_role()', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.current_user_role()', 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'current_user_role() grants do not match the expected role contract.';
  END IF;

  IF to_regprocedure('public.is_active_admin()') IS NOT NULL
     AND (
       has_function_privilege('anon', 'public.is_active_admin()', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.is_active_admin()', 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'is_active_admin() grants do not match the expected role contract.';
  END IF;

  IF to_regprocedure('public.is_admin()') IS NOT NULL
     AND (
       has_function_privilege('anon', 'public.is_admin()', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'is_admin() grants do not match the expected role contract.';
  END IF;

  FOR v_function IN
    SELECT DISTINCT p.oid::regprocedure AS signature, p.oid
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND (
        p.prorettype = 'trigger'::regtype
        OR EXISTS (
          SELECT 1
          FROM pg_trigger AS t
          WHERE t.tgfoid = p.oid
            AND NOT t.tgisinternal
        )
      )
  LOOP
    IF has_function_privilege('anon', v_function.oid, 'EXECUTE')
       OR has_function_privilege('authenticated', v_function.oid, 'EXECUTE')
       OR has_function_privilege('service_role', v_function.oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'Trigger-returning or trigger-bound function % remains executable by an API role.', v_function.signature;
    END IF;
  END LOOP;
END;
$verify$;

COMMIT;
