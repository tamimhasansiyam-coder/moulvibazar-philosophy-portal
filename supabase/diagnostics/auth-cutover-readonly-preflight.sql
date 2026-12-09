-- OpenShelf? No: MGC Philosophy Portal Auth cutover preflight.
-- READ-ONLY ONLY. Safe to run against production for inspection.
-- This script performs SELECTs only: it does not modify schema, data, roles,
-- policies, functions, triggers, settings, or Auth users.
--
-- Review every result before applying any migration. In particular, do not
-- replace handle_new_auth_user() unless its live definition and trigger
-- binding have been compared with migration 008.

-- 1) Existing Auth/profile triggers and their exact function bindings.
SELECT
  n.nspname AS table_schema,
  c.relname AS table_name,
  t.tgname AS trigger_name,
  pg_get_triggerdef(t.oid, true) AS trigger_definition,
  pn.nspname AS function_schema,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS function_arguments,
  pg_get_functiondef(p.oid) AS function_definition
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_proc p ON p.oid = t.tgfoid
JOIN pg_namespace pn ON pn.oid = p.pronamespace
WHERE NOT t.tgisinternal
  AND (
    (n.nspname = 'auth' AND c.relname = 'users')
    OR (n.nspname = 'public' AND c.relname IN ('profiles', 'teacher_applications'))
  )
ORDER BY n.nspname, c.relname, t.tgname;

-- 2) Profile role/status distribution. Counts only; no user identifiers.
SELECT role, status, count(*) AS profile_count
FROM public.profiles
GROUP BY role, status
ORDER BY role, status;

-- 3) Role/status-related constraints on profiles.
SELECT
  con.conname AS constraint_name,
  pg_get_constraintdef(con.oid, true) AS constraint_definition,
  con.contype AS constraint_type
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'profiles'
ORDER BY con.conname;

-- 4) RLS state and policies for Auth-sensitive tables.
SELECT
  n.nspname AS table_schema,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls,
  pol.polname AS policy_name,
  pol.polcmd AS policy_command,
  pol.polpermissive AS permissive,
  pg_get_expr(pol.polqual, pol.polrelid) AS using_expression,
  pg_get_expr(pol.polwithcheck, pol.polrelid) AS check_expression,
  ARRAY(
    SELECT CASE WHEN role_oid = 0 THEN 'PUBLIC'
                ELSE pg_get_userbyid(role_oid)
           END
    FROM unnest(pol.polroles) AS role_oid
  ) AS policy_roles
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_policy pol ON pol.polrelid = c.oid
WHERE n.nspname = 'public'
  AND c.relname IN ('profiles', 'teacher_applications', 'teachers',
                    'site_public_info', 'notice_comments')
ORDER BY c.relname, pol.polname;

-- 5) Column-level privileges on profiles for client roles.
SELECT
  grantee,
  privilege_type,
  column_name
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name = 'profiles'
  AND grantee IN ('anon', 'authenticated')
ORDER BY grantee, column_name, privilege_type;

-- 6) Required tables/functions that migrations may create or alter.
SELECT
  to_regclass('public.profiles') AS profiles_table,
  to_regclass('public.teacher_applications') AS teacher_applications_table,
  to_regclass('public.site_public_info') AS site_public_info_table,
  to_regprocedure('public.handle_new_auth_user()') AS auth_signup_function,
  to_regprocedure('public.guard_profile_role_and_status_changes()') AS profile_guard_function,
  to_regprocedure('public.current_user_role()') AS current_user_role_function;

-- 7) Function security configuration for the relevant authorization functions.
SELECT
  n.nspname AS function_schema,
  p.proname AS function_name,
  p.prosecdef AS security_definer,
  p.provolatile AS volatility,
  p.proconfig AS function_settings,
  pg_get_function_identity_arguments(p.oid) AS function_arguments
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('handle_new_auth_user',
                    'guard_profile_role_and_status_changes',
                    'current_user_role',
                    'sync_auth_user_email_to_profile',
                    'sync_approved_teacher_application')
ORDER BY p.proname;
