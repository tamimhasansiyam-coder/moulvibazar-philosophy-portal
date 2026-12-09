-- READ-ONLY verification of the single-Developer Super Admin invariant.
-- Run after migration 015. No user identifiers or secret values are returned.

SELECT
  state.completed_at IS NOT NULL AS developer_binding_completed,
  state.completed_user_id IS NOT NULL AS developer_uid_bound,
  (
    SELECT count(*) = 1
    FROM public.profiles
    WHERE role = 'super_admin' AND status = 'active'
  ) AS exactly_one_active_super_admin,
  EXISTS (
    SELECT 1
    FROM public.profiles profile
    WHERE profile.role = 'super_admin'
      AND profile.status = 'active'
      AND profile.id = state.completed_user_id
  ) AS bound_account_matches_super_admin
FROM public.super_admin_bootstrap_state state
WHERE state.singleton = TRUE;

SELECT
  policy.polname AS policy_name,
  policy.polpermissive AS permissive,
  pg_get_expr(policy.polqual, policy.polrelid) AS using_expression,
  ARRAY(
    SELECT CASE WHEN role_oid = 0 THEN 'PUBLIC'
                ELSE pg_get_userbyid(role_oid)
           END
    FROM unnest(policy.polroles) AS role_oid
  ) AS policy_roles
FROM pg_policy policy
JOIN pg_class table_ref ON table_ref.oid = policy.polrelid
JOIN pg_namespace schema_ref ON schema_ref.oid = table_ref.relnamespace
WHERE schema_ref.nspname = 'public'
  AND table_ref.relname = 'profiles'
  AND policy.polcmd = 'r'
ORDER BY policy.polname;

SELECT
  p.proname AS function_name,
  p.prosecdef AS security_definer,
  p.proconfig AS function_settings,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('is_designated_developer', 'is_super_admin',
                    'is_department_admin', 'guard_profile_role_and_status_changes')
ORDER BY p.proname;

SELECT
  index_class.relname AS index_name,
  pg_get_indexdef(index_class.oid) AS index_definition
FROM pg_class index_class
JOIN pg_index index_info ON index_info.indexrelid = index_class.oid
JOIN pg_class table_ref ON table_ref.oid = index_info.indrelid
JOIN pg_namespace schema_ref ON schema_ref.oid = table_ref.relnamespace
WHERE schema_ref.nspname = 'public'
  AND table_ref.relname = 'profiles'
  AND index_class.relname = 'profiles_single_super_admin_idx';

SELECT
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'teachers'
      AND column_name = 'is_private'
  ) AS private_teacher_marker_exists,
  EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.teachers'::regclass
      AND tgname = 'teachers_guard_private_developer_row'
      AND NOT tgisinternal
  ) AS private_teacher_guard_trigger_exists;

SELECT
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'teacher_applications'
      AND column_name = 'is_private'
  ) AS private_teacher_application_marker_exists,
  EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.teacher_applications'::regclass
      AND polname = 'Hide private Developer teacher application'
      AND NOT polpermissive
  ) AS private_teacher_application_policy_exists;

SELECT
  EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.super_admin_bootstrap_state'::regclass
      AND tgname = 'super_admin_bootstrap_state_immutable'
      AND NOT tgisinternal
  ) AS bootstrap_binding_immutable_trigger_exists,
  has_table_privilege('service_role', 'public.super_admin_bootstrap_state', 'SELECT') AS service_role_can_select_bootstrap,
  has_table_privilege('service_role', 'public.super_admin_bootstrap_state', 'UPDATE') AS service_role_can_update_bootstrap;
