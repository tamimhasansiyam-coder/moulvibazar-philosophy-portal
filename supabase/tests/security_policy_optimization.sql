-- Diagnostic detail is included in failures to identify the exact policy and expression.
-- Post-migration checks for 032/033.
-- Read-only assertions; run after applying migrations in a staging/test database.

DO $test$
DECLARE
  duplicate_policy_count INTEGER;
  duplicate_policy_details TEXT;
BEGIN
  IF has_function_privilege('anon', 'public.current_user_role()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute current_user_role().';
  END IF;
  IF has_function_privilege('anon', 'public.is_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute is_admin().';
  END IF;
  IF has_function_privilege('anon', 'public.guard_academic_catalog_parent_delete()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute trigger-only functions.';
  END IF;
  IF has_function_privilege('authenticated', 'public.guard_academic_catalog_parent_delete()', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must not execute trigger-only functions.';
  END IF;
  IF has_function_privilege('anon', 'public.guard_course_offering_identity_update()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.guard_course_offering_identity_update()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.sync_auth_user_email_to_profile()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.sync_auth_user_email_to_profile()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.validate_academic_course_offering()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.validate_academic_course_offering()', 'EXECUTE') THEN
    RAISE EXCEPTION 'A trigger-only SECURITY DEFINER function is exposed to an API role.';
  END IF;

  -- These legacy helpers exist in some Production histories but are absent from
  -- a clean migration 001-035 install. Test them only when the function exists.
  IF to_regprocedure('public.prevent_self_role_escalation()') IS NOT NULL
     AND (
       has_function_privilege('anon', to_regprocedure('public.prevent_self_role_escalation()'), 'EXECUTE')
       OR has_function_privilege('authenticated', to_regprocedure('public.prevent_self_role_escalation()'), 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'Legacy prevent_self_role_escalation() remains API-executable.';
  END IF;

  IF to_regprocedure('public.protect_profile_privileges()') IS NOT NULL
     AND (
       has_function_privilege('anon', to_regprocedure('public.protect_profile_privileges()'), 'EXECUTE')
       OR has_function_privilege('authenticated', to_regprocedure('public.protect_profile_privileges()'), 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'Legacy protect_profile_privileges() remains API-executable.';
  END IF;
  IF NOT has_function_privilege('anon', 'public.get_public_portal_stats()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Public portal statistics must remain available to anon.';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.get_student_management_page(text,text,text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated staff must be able to execute student-management RPC.';
  END IF;
  IF has_function_privilege('anon', 'public.get_student_management_page(text,text,text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute student-management RPC.';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.update_student_profile(uuid,text,text,text,text,text,text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated staff must be able to execute the restricted student update RPC.';
  END IF;
  IF has_function_privilege('anon', 'public.update_student_profile(uuid,text,text,text,text,text,text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute the student update RPC.';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.get_attendance_student_roster(integer,integer)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.get_attendance_student_roster(integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Attendance roster RPC grants are incorrect.';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.get_attendance_session_summaries(uuid[])', 'EXECUTE')
     OR has_function_privilege('anon', 'public.get_attendance_session_summaries(uuid[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'Attendance summary RPC grants are incorrect.';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.get_attendance_dashboard_summary()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated staff must be able to execute the attendance dashboard summary RPC.';
  END IF;
  IF has_function_privilege('anon', 'public.get_attendance_dashboard_summary()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute the attendance dashboard summary RPC.';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.get_attendance_report(text,text,uuid,text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated staff must be able to execute attendance-report RPC.';
  END IF;
  IF has_function_privilege('anon', 'public.get_attendance_report(text,text,uuid,text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute attendance-report RPC.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'guard_chat_message_update'
      AND p.proconfig IS NOT NULL
      AND array_to_string(p.proconfig, ',') ILIKE '%search_path=pg_catalog, auth%'
  ) THEN
    RAISE EXCEPTION 'guard_chat_message_update must have a fixed search_path.';
  END IF;

  SELECT COUNT(*), string_agg(
    format('%I command=%s role=%s policies=%s',
      tablename, policy_command, role_name, policy_names),
    E'\\n'
  )
  INTO duplicate_policy_count, duplicate_policy_details
  FROM (
    SELECT
      p.tablename,
      p.cmd AS policy_command,
      role_name::text AS role_name,
      array_agg(p.policyname ORDER BY p.policyname)::text AS policy_names
    FROM pg_policies AS p
    CROSS JOIN LATERAL unnest(p.roles) AS role_name
    WHERE p.schemaname = 'public'
      AND p.permissive = 'PERMISSIVE'
    GROUP BY p.tablename, p.cmd, role_name
    HAVING COUNT(*) > 1
  ) AS duplicate_policies;

  IF duplicate_policy_count > 0 THEN
    RAISE EXCEPTION 'Found % overlapping permissive policy groups: %',
      duplicate_policy_count, duplicate_policy_details;
  END IF;

  SELECT string_agg(
    format('%I policy=%I qual=%s with_check=%s',
      tablename, policyname, COALESCE(qual, '<none>'), COALESCE(with_check, '<none>')),
    E'\\n'
  )
  INTO duplicate_policy_details
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (
      (qual ILIKE '%auth.uid()%' AND qual NOT ILIKE '%SELECT auth.uid%')
      OR (with_check ILIKE '%auth.uid()%' AND with_check NOT ILIKE '%SELECT auth.uid%')
      OR (qual ILIKE '%current_user_role()%' AND qual NOT ILIKE '%SELECT current_user_role%')
      OR (with_check ILIKE '%current_user_role()%' AND with_check NOT ILIKE '%SELECT current_user_role%')
    );

  IF duplicate_policy_details IS NOT NULL THEN
    RAISE EXCEPTION 'RLS per-row identity evaluation found: %', duplicate_policy_details;
  END IF;
END;
$test$;
