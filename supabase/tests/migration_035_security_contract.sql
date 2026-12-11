-- Migration 035 authorization contract.
-- Read-only assertions. Runs only against the disposable local Supabase database in CI.
DO $contract$
DECLARE
  session_fn TEXT;
  guard_fn TEXT;
  teacher_settings_fn TEXT;
  course_policy_count INTEGER;
  trigger_count INTEGER;
BEGIN
  SELECT pg_get_functiondef('public.manage_academic_session_v2(text,uuid,text,smallint[],date,date,text,boolean)'::regprocedure)
    INTO session_fn;

  IF session_fn IS NULL
     OR session_fn NOT ILIKE '%department_admin%'
     OR session_fn NOT ILIKE '%super_admin%'
     OR session_fn ILIKE '%teacher%' THEN
    RAISE EXCEPTION 'Migration 035 contract: session management must be restricted to Department Admin and Super Admin; teachers must not be allowed.';
  END IF;

  IF NOT has_function_privilege('authenticated',
       'public.manage_academic_session_v2(text,uuid,text,smallint[],date,date,text,boolean)', 'EXECUTE')
     OR has_function_privilege('anon',
       'public.manage_academic_session_v2(text,uuid,text,smallint[],date,date,text,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Migration 035 contract: session RPC grants must be authenticated-only.';
  END IF;

  SELECT pg_get_functiondef('public.guard_department_academic_configuration_write()'::regprocedure)
    INTO guard_fn;
  IF guard_fn IS NULL OR guard_fn NOT ILIKE '%is_department_admin%' THEN
    RAISE EXCEPTION 'Migration 035 contract: write guard must enforce Department Admin/Super Admin helper.';
  END IF;

  SELECT count(*) INTO trigger_count
  FROM pg_trigger t
  JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public'
    AND NOT t.tgisinternal
    AND t.tgname IN (
      'guard_courses_department_admin',
      'guard_academic_sessions_department_admin',
      'guard_course_offerings_department_admin'
    )
    AND t.tgenabled IN ('O','A');
  IF trigger_count <> 3 THEN
    RAISE EXCEPTION 'Migration 035 contract: expected 3 enabled department configuration guards, found %.', trigger_count;
  END IF;

  SELECT count(*) INTO course_policy_count
  FROM pg_policies
  WHERE schemaname='public'
    AND tablename='courses'
    AND policyname='Department admins manage courses'
    AND cmd='ALL'
    AND roles @> ARRAY['authenticated']::name[]
    AND qual ILIKE '%is_department_admin%'
    AND with_check ILIKE '%is_department_admin%';
  IF course_policy_count <> 1 THEN
    RAISE EXCEPTION 'Migration 035 contract: expected exactly one Department Admin-only ALL policy on courses.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public'
      AND tablename='courses'
      AND cmd IN ('INSERT','UPDATE','DELETE','ALL')
      AND policyname <> 'Department admins manage courses'
      AND roles && ARRAY['authenticated']::name[]
  ) THEN
    RAISE EXCEPTION 'Migration 035 contract: another authenticated courses write policy may OR-bypass the Department Admin policy.';
  END IF;

  SELECT pg_get_functiondef('public.update_teacher_general_settings(jsonb)'::regprocedure)
    INTO teacher_settings_fn;
  IF teacher_settings_fn IS NULL
     OR teacher_settings_fn NOT ILIKE '%actor_role%'
     OR teacher_settings_fn NOT ILIKE '%teacher%'
     OR teacher_settings_fn NOT ILIKE '%contact_address%'
     OR teacher_settings_fn NOT ILIKE '%help_url%' THEN
    RAISE EXCEPTION 'Migration 035 contract: teacher settings RPC must enforce role and field allowlist.';
  END IF;

  IF NOT has_function_privilege('authenticated',
       'public.update_teacher_general_settings(jsonb)', 'EXECUTE')
     OR has_function_privilege('anon',
       'public.update_teacher_general_settings(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Migration 035 contract: teacher settings RPC grants must be authenticated-only.';
  END IF;

  RAISE NOTICE 'Migration 035 security contract passed: session role, grants, guards, courses policy and teacher settings RPC.';
END;
$contract$;
