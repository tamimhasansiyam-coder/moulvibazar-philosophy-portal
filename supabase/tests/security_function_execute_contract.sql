-- Read-only contract checks for migration 037.
DO $test$
DECLARE
  v_function record;
BEGIN
  IF to_regprocedure('public.get_public_portal_stats()') IS NOT NULL
     AND NOT has_function_privilege('anon', 'public.get_public_portal_stats()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Public portal statistics must remain available to anon.';
  END IF;

  IF to_regprocedure('public.current_user_role()') IS NOT NULL
     AND (
       has_function_privilege('anon', 'public.current_user_role()', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.current_user_role()', 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'current_user_role() grants are incorrect.';
  END IF;

  IF to_regprocedure('public.is_active_admin()') IS NOT NULL
     AND (
       has_function_privilege('anon', 'public.is_active_admin()', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.is_active_admin()', 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'is_active_admin() grants are incorrect.';
  END IF;

  IF to_regprocedure('public.is_admin()') IS NOT NULL
     AND (
       has_function_privilege('anon', 'public.is_admin()', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'is_admin() grants are incorrect.';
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
      RAISE EXCEPTION 'Trigger-returning or trigger-bound function % is directly executable by an API role.', v_function.signature;
    END IF;
  END LOOP;
END;
$test$;
