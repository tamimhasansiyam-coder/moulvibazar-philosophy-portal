-- Chat/session/directive production schema audit.
-- Metadata only; run in a READ ONLY transaction. No user rows or message bodies are read.
\pset pager off
\echo '=== CHAT-RELATED RELATIONS AND COLUMNS ==='
SELECT c.relname AS relation_name,
       CASE c.relkind WHEN 'r' THEN 'table' WHEN 'p' THEN 'partitioned_table'
         WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized_view' ELSE c.relkind::text END AS object_type,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls,
       a.attname AS column_name,
       pg_catalog.format_type(a.atttypid,a.atttypmod) AS data_type,
       a.attnotnull AS not_null,
       pg_get_expr(ad.adbin,ad.adrelid) AS default_expression
FROM pg_class c
JOIN pg_namespace n ON n.oid=c.relnamespace
LEFT JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
LEFT JOIN pg_attrdef ad ON ad.adrelid=c.oid AND ad.adnum=a.attnum
WHERE n.nspname='public'
  AND (c.relname ILIKE '%chat%' OR c.relname ILIKE '%session%' OR c.relname ILIKE '%directive%' OR c.relname ILIKE '%inquir%')
  AND c.relkind IN ('r','p','v','m')
ORDER BY c.relname,a.attnum;
\echo '=== CHAT-RELATED RLS POLICIES ==='
SELECT c.relname AS relation_name,p.polname AS policy_name,
       CASE p.polcmd WHEN '*' THEN 'ALL' WHEN 'r' THEN 'SELECT' WHEN 'a' THEN 'INSERT'
         WHEN 'w' THEN 'UPDATE' WHEN 'd' THEN 'DELETE' ELSE p.polcmd::text END AS command,
       CASE WHEN p.polpermissive THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END AS policy_mode,
       ARRAY(SELECT CASE WHEN x.role_oid=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.role_oid) END
             FROM unnest(p.polroles) AS x(role_oid)) AS applies_to,
       pg_get_expr(p.polqual,p.polrelid) AS using_expression,
       pg_get_expr(p.polwithcheck,p.polrelid) AS check_expression
FROM pg_policy p
JOIN pg_class c ON c.oid=p.polrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public'
  AND (c.relname ILIKE '%chat%' OR c.relname ILIKE '%session%' OR c.relname ILIKE '%directive%' OR c.relname ILIKE '%inquir%')
ORDER BY c.relname,p.polname;
\echo '=== CHAT-RELATED CLIENT TABLE GRANTS ==='
SELECT table_name,grantee,privilege_type
FROM information_schema.table_privileges
WHERE table_schema='public'
  AND (table_name ILIKE '%chat%' OR table_name ILIKE '%session%' OR table_name ILIKE '%directive%' OR table_name ILIKE '%inquir%')
  AND grantee IN ('PUBLIC','anon','authenticated','service_role')
ORDER BY table_name,grantee,privilege_type;
\echo '=== CHAT-RELATED CLIENT COLUMN GRANTS ==='
SELECT table_name,column_name,grantee,privilege_type
FROM information_schema.column_privileges
WHERE table_schema='public'
  AND (table_name ILIKE '%chat%' OR table_name ILIKE '%session%' OR table_name ILIKE '%directive%' OR table_name ILIKE '%inquir%')
  AND grantee IN ('PUBLIC','anon','authenticated','service_role')
ORDER BY table_name,column_name,grantee,privilege_type;
\echo '=== CHAT-RELATED FUNCTIONS AND EXECUTION RIGHTS ==='
SELECT p.proname AS function_name,pg_get_function_identity_arguments(p.oid) AS arguments,
       p.prosecdef AS security_definer,p.proconfig AS function_settings,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_can_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_can_execute,
       pg_get_functiondef(p.oid) AS definition
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public'
  AND (p.proname ILIKE '%chat%' OR p.proname ILIKE '%session%' OR p.proname ILIKE '%directive%' OR p.proname ILIKE '%inquir%')
ORDER BY p.proname,pg_get_function_identity_arguments(p.oid);
\echo '=== LEGACY ADMIN ROLE REFERENCES IN CHAT POLICIES ==='
SELECT c.relname AS relation_name,p.polname AS policy_name,
       concat_ws(' ',pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid)) AS policy_expression
FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public'
  AND (c.relname ILIKE '%chat%' OR c.relname ILIKE '%session%' OR c.relname ILIKE '%directive%' OR c.relname ILIKE '%inquir%')
  AND concat_ws(' ',pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid)) ILIKE '%admin%';
\echo '=== AUDIT SCOPE SUMMARY ==='
SELECT count(*) AS matching_relations
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m')
  AND (c.relname ILIKE '%chat%' OR c.relname ILIKE '%session%' OR c.relname ILIKE '%directive%' OR c.relname ILIKE '%inquir%');
