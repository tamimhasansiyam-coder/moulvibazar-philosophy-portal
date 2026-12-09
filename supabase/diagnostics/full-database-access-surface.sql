-- Full application database access-surface audit.
-- READ-ONLY: intended to run inside BEGIN READ ONLY / COMMIT.
-- Emits schema metadata only; never selects user records, secrets, or file contents.

\pset pager off
\echo '=== PUBLIC TABLES: RLS STATE ==='
SELECT n.nspname AS schema_name, c.relname AS object_name,
       CASE c.relkind WHEN 'r' THEN 'table' WHEN 'p' THEN 'partitioned_table'
         WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized_view' ELSE c.relkind::text END AS object_type,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m')
ORDER BY c.relkind, c.relname;

\echo '=== PUBLIC TABLES: ALL RLS POLICIES ==='
SELECT c.relname AS table_name, p.polname AS policy_name,
       CASE p.polcmd WHEN '*' THEN 'ALL' WHEN 'r' THEN 'SELECT'
         WHEN 'a' THEN 'INSERT' WHEN 'w' THEN 'UPDATE' WHEN 'd' THEN 'DELETE' ELSE p.polcmd::text END AS command,
       CASE WHEN p.polpermissive THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END AS policy_mode,
       ARRAY(SELECT CASE WHEN x.role_oid=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.role_oid) END
             FROM unnest(p.polroles) AS x(role_oid)) AS applies_to,
       pg_get_expr(p.polqual,p.polrelid) AS using_expression,
       pg_get_expr(p.polwithcheck,p.polrelid) AS check_expression
FROM pg_policy p
JOIN pg_class c ON c.oid=p.polrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public'
ORDER BY c.relname,p.polname;

\echo '=== PUBLIC TABLES: CLIENT TABLE GRANTS ==='
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema='public'
  AND grantee IN ('PUBLIC','anon','authenticated','service_role')
ORDER BY table_name,grantee,privilege_type;

\echo '=== PUBLIC TABLES: CLIENT COLUMN GRANTS ==='
SELECT table_name,column_name,grantee,privilege_type
FROM information_schema.column_privileges
WHERE table_schema='public'
  AND grantee IN ('PUBLIC','anon','authenticated','service_role')
ORDER BY table_name,column_name,grantee,privilege_type;

\echo '=== PUBLIC VIEWS: DEFINITIONS AND CLIENT ACCESS ==='
SELECT schemaname,viewname,viewowner,definition,
       has_table_privilege('anon',format('%I.%I',schemaname,viewname),'SELECT') AS anon_can_select,
       has_table_privilege('authenticated',format('%I.%I',schemaname,viewname),'SELECT') AS authenticated_can_select
FROM pg_views WHERE schemaname='public' ORDER BY viewname;

\echo '=== CLIENT-EXECUTABLE SECURITY DEFINER FUNCTIONS ==='
SELECT p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS arguments,
       p.prosecdef AS security_definer,
       p.proconfig AS function_settings,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_can_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_can_execute,
       pg_get_functiondef(p.oid) AS definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prosecdef
  AND (has_function_privilege('anon',p.oid,'EXECUTE')
       OR has_function_privilege('authenticated',p.oid,'EXECUTE'))
ORDER BY p.proname,pg_get_function_identity_arguments(p.oid);

\echo '=== STORAGE BUCKET CONFIGURATION (NO OBJECT CONTENTS) ==='
SELECT id,name,public,file_size_limit,allowed_mime_types
FROM storage.buckets ORDER BY name;

\echo '=== STORAGE OBJECTS RLS AND POLICIES ==='
SELECT c.relname AS table_name,c.relrowsecurity AS rls_enabled,c.relforcerowsecurity AS force_rls,
       p.polname AS policy_name,
       CASE p.polcmd WHEN '*' THEN 'ALL' WHEN 'r' THEN 'SELECT'
         WHEN 'a' THEN 'INSERT' WHEN 'w' THEN 'UPDATE' WHEN 'd' THEN 'DELETE' ELSE p.polcmd::text END AS command,
       CASE WHEN p.polpermissive THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END AS policy_mode,
       ARRAY(SELECT CASE WHEN x.role_oid=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.role_oid) END
             FROM unnest(p.polroles) AS x(role_oid)) AS applies_to,
       pg_get_expr(p.polqual,p.polrelid) AS using_expression,
       pg_get_expr(p.polwithcheck,p.polrelid) AS check_expression
FROM pg_class c
JOIN pg_namespace n ON n.oid=c.relnamespace
LEFT JOIN pg_policy p ON p.polrelid=c.oid
WHERE n.nspname='storage' AND c.relname IN ('objects','buckets')
ORDER BY c.relname,p.polname;

\echo '=== STORAGE SCHEMA CLIENT GRANTS ==='
SELECT table_name,grantee,privilege_type
FROM information_schema.table_privileges
WHERE table_schema='storage'
  AND table_name IN ('objects','buckets')
  AND grantee IN ('PUBLIC','anon','authenticated','service_role')
ORDER BY table_name,grantee,privilege_type;

\echo '=== AUDIT SCOPE ==='
SELECT count(*) AS public_relations_reviewed
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m');
