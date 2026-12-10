-- Read-only role matrix for migration 030.
-- Run after applying 030 in a disposable/staging database or inside a reviewed
-- transaction. This script does not modify application rows.

BEGIN;

-- Student: only the student's own profile; no other student or Developer row.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::text FROM public.profiles
   WHERE role = 'student' AND status = 'active'
   ORDER BY created_at LIMIT 1),
  true
);
SET LOCAL ROLE authenticated;
SELECT
  'student' AS actor,
  count(*) FILTER (WHERE id = auth.uid()) AS own_profiles_visible,
  count(*) FILTER (WHERE role = 'student' AND id <> auth.uid()) AS other_students_visible,
  count(*) FILTER (WHERE role = 'super_admin' AND id <> auth.uid()) AS other_super_admin_profiles_visible
FROM public.profiles;
RESET ROLE;

-- Teacher: can read ordinary profiles for authorized student management,
-- but cannot read the Developer/Super Admin profile.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::text FROM public.profiles
   WHERE role = 'teacher' AND status = 'active'
   ORDER BY created_at LIMIT 1),
  true
);
SET LOCAL ROLE authenticated;
SELECT
  'teacher' AS actor,
  count(*) FILTER (WHERE id = auth.uid()) AS own_profiles_visible,
  count(*) FILTER (WHERE role = 'student') AS student_profiles_visible,
  count(*) FILTER (WHERE role IN ('teacher', 'department_admin') AND id <> auth.uid()) AS other_staff_profiles_visible,
  count(*) FILTER (WHERE role = 'super_admin' AND id <> auth.uid()) AS other_super_admin_profiles_visible
FROM public.profiles;
RESET ROLE;

-- Department administrator: ordinary profiles visible; Developer row hidden.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT id::text FROM public.profiles
   WHERE role = 'department_admin' AND status = 'active'
   ORDER BY created_at LIMIT 1),
  true
);
SET LOCAL ROLE authenticated;
SELECT
  'department_admin' AS actor,
  count(*) FILTER (WHERE role = 'student') AS student_profiles_visible,
  count(*) FILTER (WHERE role = 'super_admin' AND id <> auth.uid()) AS other_super_admin_profiles_visible
FROM public.profiles;
RESET ROLE;

-- Designated Developer: own Super Admin profile and ordinary profiles visible.
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT completed_user_id::text
   FROM public.super_admin_bootstrap_state
   WHERE singleton = true AND completed_at IS NOT NULL),
  true
);
SET LOCAL ROLE authenticated;
SELECT
  'designated_developer' AS actor,
  count(*) FILTER (WHERE id = auth.uid()) AS own_profiles_visible,
  count(*) FILTER (WHERE role <> 'super_admin') AS ordinary_profiles_visible,
  count(*) FILTER (WHERE role = 'super_admin' AND id <> auth.uid()) AS other_super_admin_profiles_visible
FROM public.profiles;
RESET ROLE;

ROLLBACK;
