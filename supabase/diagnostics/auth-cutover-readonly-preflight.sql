-- MGC Philosophy Portal Auth cutover preflight.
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
    SELECT CASE WHEN roles.role_oid = 0 THEN 'PUBLIC'
                ELSE pg_get_userbyid(roles.role_oid)
           END
    FROM unnest(pol.polroles) AS roles(role_oid)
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

-- 7) Function security configuration for relevant authorization functions.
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


-- 8) Migration 010 bootstrap state: existence, RLS, policies and client grants.
SELECT
  to_regclass('public.super_admin_bootstrap_state') AS bootstrap_state_table,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls,
  COALESCE(array_agg(pol.polname) FILTER (WHERE pol.polname IS NOT NULL), ARRAY[]::text[]) AS policy_names
FROM (SELECT to_regclass('public.super_admin_bootstrap_state') AS oid) target
LEFT JOIN pg_class c ON c.oid = target.oid
LEFT JOIN pg_policy pol ON pol.polrelid = c.oid
GROUP BY c.relrowsecurity, c.relforcerowsecurity;

SELECT grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name = 'super_admin_bootstrap_state'
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
ORDER BY grantee, privilege_type;

-- 9) Migration 011: RLS state and every policy on its seven target tables,
-- plus audit_logs. This exposes permissive legacy policies that may survive
-- alongside a newly added restrictive-looking policy.
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls,
  pol.polname AS policy_name,
  pol.polcmd AS policy_command,
  pol.polpermissive AS permissive,
  pg_get_expr(pol.polqual, pol.polrelid) AS using_expression,
  pg_get_expr(pol.polwithcheck, pol.polrelid) AS check_expression,
  ARRAY(
    SELECT CASE WHEN roles.role_oid = 0 THEN 'PUBLIC'
                ELSE pg_get_userbyid(roles.role_oid)
           END
    FROM unnest(pol.polroles) AS roles(role_oid)
  ) AS policy_roles
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_policy pol ON pol.polrelid = c.oid
WHERE n.nspname = 'public'
  AND c.relname IN (
    'attendance_records', 'attendance_sessions', 'attendance_settings',
    'class_routines', 'courses', 'notices', 'study_materials', 'audit_logs'
  )
ORDER BY c.relname, pol.polname;

-- 10) Table-level client privileges for Migration 011 targets.
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'attendance_records', 'attendance_sessions', 'attendance_settings',
    'class_routines', 'courses', 'notices', 'study_materials', 'audit_logs'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
ORDER BY table_name, grantee, privilege_type;

-- 11) Exact Super Admin profile visibility policy and all profile SELECT
-- policies. PostgreSQL permissive policies are OR-combined; a restrictive
-- policy is AND-combined, so both types must be inspected.
SELECT
  pol.polname AS policy_name,
  pol.polcmd AS policy_command,
  pol.polpermissive AS permissive,
  pg_get_expr(pol.polqual, pol.polrelid) AS using_expression,
  ARRAY(
    SELECT CASE WHEN roles.role_oid = 0 THEN 'PUBLIC'
                ELSE pg_get_userbyid(roles.role_oid)
           END
    FROM unnest(pol.polroles) AS roles(role_oid)
  ) AS policy_roles
FROM pg_policy pol
JOIN pg_class c ON c.oid = pol.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'profiles'
  AND pol.polcmd IN ('r', '*')
ORDER BY pol.polname;

-- 12) Super Admin helper function definitions and execute grants.
SELECT
  p.proname AS function_name,
  pg_get_functiondef(p.oid) AS function_definition,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
  has_function_privilege('public', p.oid, 'EXECUTE') AS public_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('is_super_admin', 'is_department_admin', 'is_admin')
ORDER BY p.proname;


-- 13) Public views and materialized views that reference profiles.
-- Owner-executed views can bypass underlying RLS unless configured as invoker views.
SELECT
  schemaname,
  viewname,
  viewowner,
  definition,
  has_table_privilege('anon', format('%I.%I', schemaname, viewname), 'SELECT') AS anon_can_select,
  has_table_privilege('authenticated', format('%I.%I', schemaname, viewname), 'SELECT') AS authenticated_can_select
FROM pg_views
WHERE schemaname = 'public'
  AND definition ILIKE '%profiles%'
ORDER BY viewname;

SELECT
  schemaname,
  matviewname,
  matviewowner,
  definition,
  has_table_privilege('anon', format('%I.%I', schemaname, matviewname), 'SELECT') AS anon_can_select,
  has_table_privilege('authenticated', format('%I.%I', schemaname, matviewname), 'SELECT') AS authenticated_can_select
FROM pg_matviews
WHERE schemaname = 'public'
  AND definition ILIKE '%profiles%'
ORDER BY matviewname;

-- 14) Public SECURITY DEFINER functions that reference profiles.
-- Review any client-executable function for profile data exposure outside RLS.
SELECT
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS function_arguments,
  p.prosecdef AS security_definer,
  p.proconfig AS function_settings,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
  pg_get_functiondef(p.oid) AS function_definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prosecdef
  AND p.prosrc ILIKE '%profiles%'
ORDER BY p.proname, pg_get_function_identity_arguments(p.oid);


-- 15) Bootstrap state: report only booleans; never emit the bound Developer UUID.
SELECT
  to_regclass('public.super_admin_bootstrap_state') IS NOT NULL AS bootstrap_table_exists,
  COALESCE((
    SELECT completed_at IS NOT NULL
    FROM public.super_admin_bootstrap_state
    WHERE singleton = TRUE
  ), FALSE) AS developer_binding_already_completed,
  COALESCE((
    SELECT completed_user_id IS NOT NULL
    FROM public.super_admin_bootstrap_state
    WHERE singleton = TRUE
  ), FALSE) AS developer_uid_already_bound,
  COALESCE((
    SELECT count(*) = 1
    FROM public.profiles profile
    JOIN public.super_admin_bootstrap_state state
      ON state.completed_user_id = profile.id
    WHERE state.singleton = TRUE
      AND profile.role = 'super_admin'
      AND profile.status = 'active'
  ), FALSE) AS stored_binding_matches_active_super_admin;

-- Check whether service_role has direct access to the private bootstrap table.
SELECT
  has_table_privilege('service_role', 'public.super_admin_bootstrap_state', 'SELECT') AS service_role_can_select,
  has_table_privilege('service_role', 'public.super_admin_bootstrap_state', 'INSERT') AS service_role_can_insert,
  has_table_privilege('service_role', 'public.super_admin_bootstrap_state', 'UPDATE') AS service_role_can_update,
  has_table_privilege('service_role', 'public.super_admin_bootstrap_state', 'DELETE') AS service_role_can_delete;

-- Teacher application table access and policies, without returning applicant data.
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls,
  has_table_privilege('anon', c.oid, 'SELECT') AS anon_can_select,
  has_table_privilege('authenticated', c.oid, 'SELECT') AS authenticated_can_select,
  has_table_privilege('service_role', c.oid, 'SELECT') AS service_role_can_select,
  p.polname AS policy_name,
  p.polcmd AS policy_command,
  p.polpermissive AS permissive,
  pg_get_expr(p.polqual, p.polrelid) AS using_expression,
  pg_get_expr(p.polwithcheck, p.polrelid) AS check_expression
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_policy p ON p.polrelid = c.oid
WHERE n.nspname = 'public'
  AND c.relname = 'teacher_applications'
ORDER BY p.polname;
