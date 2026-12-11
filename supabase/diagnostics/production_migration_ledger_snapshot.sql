-- READ-ONLY Production migration/schema inventory.
-- SELECT statements only; no schema, data, grant, policy, extension, or ledger changes.
-- Run with a read-only connection and store output outside Git.

-- 1. Migration ledger.
SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- 2. Public columns and defaults.
SELECT table_name, ordinal_position, column_name, data_type,
       is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;

-- 3. Constraints.
SELECT n.nspname AS schema_name, t.relname AS table_name,
       c.conname, c.contype, pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint AS c
JOIN pg_class AS t ON t.oid = c.conrelid
JOIN pg_namespace AS n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
ORDER BY t.relname, c.conname;

-- 4. Index definitions.
SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- 5. Function security, settings, and effective API-role privileges.
SELECT p.oid::regprocedure AS function_signature,
       p.prosecdef AS security_definer,
       p.proconfig AS function_settings,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_execute,
       coalesce(array_to_string(p.proacl, ','), '(default ACL)') AS acl
FROM pg_proc AS p
JOIN pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prokind = 'f'
ORDER BY p.proname, p.oid::regprocedure::text;

-- 6. Trigger bindings.
SELECT t.tgname AS trigger_name, c.relname AS table_name,
       p.oid::regprocedure AS trigger_function,
       t.tgenabled AS trigger_enabled, t.tgisinternal AS internal_trigger
FROM pg_trigger AS t
JOIN pg_class AS c ON c.oid = t.tgrelid
JOIN pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_proc AS p ON p.oid = t.tgfoid
WHERE n.nspname = 'public'
ORDER BY c.relname, t.tgname;

-- 7. RLS policies.
SELECT schemaname, tablename, policyname, permissive, roles,
       cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- 8. Migration-035-related columns, indexes, and functions.
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'academic_sessions'
ORDER BY ordinal_position;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('academic_sessions', 'attendance_settings')
ORDER BY tablename, indexname;

SELECT p.oid::regprocedure AS function_signature, p.prosecdef, p.proconfig
FROM pg_proc AS p
JOIN pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'ensure_department_settings',
    'manage_academic_session_v2',
    'validate_course_offering_session_year',
    'guard_department_academic_configuration_write',
    'update_teacher_general_settings'
  )
ORDER BY p.proname;
