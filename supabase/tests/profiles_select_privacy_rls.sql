-- Read-only role matrix for migration 030.
-- Run after applying 030 in a disposable/staging database or inside a reviewed
-- transaction. This script does not modify application rows.

BEGIN;

-- Anonymous visitors must not have SELECT privilege on private profiles.
DO $test$
BEGIN
  IF has_table_privilege('anon', 'public.profiles', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous role unexpectedly has SELECT privilege on profiles.';
  END IF;
END;
$test$;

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
DO $test$
DECLARE
  own_count INTEGER;
  other_student_count INTEGER;
  other_super_admin_count INTEGER;
BEGIN
  SELECT
    count(*) FILTER (WHERE id = auth.uid()),
    count(*) FILTER (WHERE role = 'student' AND id <> auth.uid()),
    count(*) FILTER (WHERE role = 'super_admin' AND id <> auth.uid())
  INTO own_count, other_student_count, other_super_admin_count
  FROM public.profiles;
  IF own_count <> 1 OR other_student_count <> 0 OR other_super_admin_count <> 0 THEN
    RAISE EXCEPTION 'Student profile visibility boundary failed.';
  END IF;
END;
$test$;
RESET ROLE;

-- Teacher: direct profile reads are self-only; student data is returned only by the limited RPC.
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

DO $test$
DECLARE
  own_count INTEGER;
  student_count INTEGER;
  other_staff_count INTEGER;
  other_super_admin_count INTEGER;
BEGIN
  SELECT
    count(*) FILTER (WHERE id = auth.uid()),
    count(*) FILTER (WHERE role = 'student'),
    count(*) FILTER (WHERE role IN ('teacher', 'department_admin') AND id <> auth.uid()),
    count(*) FILTER (WHERE role = 'super_admin' AND id <> auth.uid())
  INTO own_count, student_count, other_staff_count, other_super_admin_count
  FROM public.profiles;

  IF own_count <> 1 OR student_count <> 0 OR other_staff_count <> 0 OR other_super_admin_count <> 0 THEN
    RAISE EXCEPTION 'Teacher profile visibility boundary failed.';
  END IF;
END;
$test$;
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
DO $test$
DECLARE
  own_count INTEGER;
  ordinary_profile_count INTEGER;
  other_super_admin_count INTEGER;
BEGIN
  SELECT
    count(*) FILTER (WHERE id = auth.uid()),
    count(*) FILTER (WHERE role <> 'super_admin'),
    count(*) FILTER (WHERE role = 'super_admin' AND id <> auth.uid())
  INTO own_count, ordinary_profile_count, other_super_admin_count
  FROM public.profiles;
  IF own_count <> 1 OR ordinary_profile_count = 0 OR other_super_admin_count <> 0 THEN
    RAISE EXCEPTION 'Department administrator profile visibility boundary failed.';
  END IF;
END;
$test$;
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
DO $test$
DECLARE
  own_count INTEGER;
  ordinary_profile_count INTEGER;
  other_super_admin_count INTEGER;
BEGIN
  SELECT
    count(*) FILTER (WHERE id = auth.uid()),
    count(*) FILTER (WHERE role <> 'super_admin'),
    count(*) FILTER (WHERE role = 'super_admin' AND id <> auth.uid())
  INTO own_count, ordinary_profile_count, other_super_admin_count
  FROM public.profiles;
  IF own_count <> 1 OR ordinary_profile_count = 0 OR other_super_admin_count <> 0 THEN
    RAISE EXCEPTION 'Designated Developer profile visibility boundary failed.';
  END IF;
END;
$test$;
RESET ROLE;

ROLLBACK;
