-- Synthetic fixture reproducing the known Migration 035 Production drift.
-- Disposable CI database only. Never run against Production.
BEGIN;

-- Recreate the observed SECURITY DEFINER authorization drift: teachers are allowed.
DO $session_drift$
DECLARE
  definition TEXT;
  altered_definition TEXT;
BEGIN
  SELECT pg_get_functiondef(
    'public.manage_academic_session_v2(text,uuid,text,smallint[],date,date,text,boolean)'::regprocedure
  ) INTO definition;

  altered_definition := replace(
    definition,
    'actor_role NOT IN (''department_admin'', ''super_admin'')',
    'actor_role NOT IN (''department_admin'', ''super_admin'', ''teacher'')'
  );

  IF altered_definition = definition THEN
    RAISE EXCEPTION 'Could not construct synthetic teacher session-RPC drift; source definition changed.';
  END IF;

  EXECUTE altered_definition;
END;
$session_drift$;

-- Recreate the missing write guards observed in Production.
DROP TRIGGER IF EXISTS guard_courses_department_admin ON public.courses;
DROP TRIGGER IF EXISTS guard_academic_sessions_department_admin ON public.academic_sessions;
DROP TRIGGER IF EXISTS guard_course_offerings_department_admin ON public.course_offerings;
DROP FUNCTION IF EXISTS public.guard_department_academic_configuration_write();

-- Recreate the missing teacher settings RPC.
DROP FUNCTION IF EXISTS public.update_teacher_general_settings(JSONB);

-- The clean-install chain already created the final profile policy. Remove it so
-- replaying migration 035 exercises its CREATE POLICY repair path.
DROP POLICY IF EXISTS "Users read own profile or admins read non-super-admin profiles"
  ON public.profiles;

-- The migration recreates this policy but does not DROP it first. Remove the
-- clean-chain copy so the synthetic drift replay can reach its CREATE POLICY step.
DROP POLICY IF EXISTS "Applicants and admins view non-private teacher applications"
  ON public.teacher_applications;

-- PostgreSQL truncates identifiers to 63 bytes; the clean-chain copy of the
-- long teachers policy therefore exists under this truncated name.
DROP POLICY IF EXISTS "Department admins manage non-private teachers and developer man"
  ON public.teachers;

-- The clean-chain copy of the public teacher-directory read policy also
-- conflicts with the migration's first CREATE POLICY during replay.
DROP POLICY IF EXISTS "Public can view active non-private teachers"
  ON public.teachers;

-- Reset the three long role-specific teacher policies whose names are
-- truncated by PostgreSQL to 63 bytes; migration 035 recreates them later.
DROP POLICY IF EXISTS "Department admins delete non-private teachers and developer man"
  ON public.teachers;
DROP POLICY IF EXISTS "Department admins insert non-private teachers and developer mana"
  ON public.teachers;
DROP POLICY IF EXISTS "Department admins update non-private teachers and developer man"
  ON public.teachers;

-- Migration 035 recreates these final read policies without dropping their
-- exact names first. Remove clean-chain copies so replay tests the repair path.
DROP POLICY IF EXISTS "Authenticated users can view published routines"
  ON public.class_routines;
DROP POLICY IF EXISTS "Authenticated users can view published notices"
  ON public.notices;
DROP POLICY IF EXISTS "Authenticated users can view published study materials"
  ON public.study_materials;
DROP POLICY IF EXISTS "Anon can read comments on published notices"
  ON public.notice_comments;
DROP POLICY IF EXISTS "Authenticated users can read accessible notice comments"
  ON public.notice_comments;

-- recreates it without an IF NOT EXISTS guard during replay.
DROP POLICY IF EXISTS "Authenticated users can view published routines"
  ON public.class_routines;

-- Recreate the legacy permissive courses policy that can OR-bypass the intended policy.
DROP POLICY IF EXISTS "Department admins manage courses" ON public.courses;
DROP POLICY IF EXISTS "Active staff can manage courses" ON public.courses;
CREATE POLICY "Active staff can manage courses"
  ON public.courses
  FOR ALL TO authenticated
  USING (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  )
  WITH CHECK (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  );

COMMIT;

DO $fixture_assert$
BEGIN
  IF pg_get_functiondef(
    'public.manage_academic_session_v2(text,uuid,text,smallint[],date,date,text,boolean)'::regprocedure
  ) NOT ILIKE '%super_admin%, ''teacher''%' THEN
    RAISE EXCEPTION 'Synthetic fixture failed to add teacher to session RPC authorization.';
  END IF;

  IF to_regprocedure('public.guard_department_academic_configuration_write()') IS NOT NULL
     OR to_regprocedure('public.update_teacher_general_settings(jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'Synthetic fixture failed to remove missing Production objects.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='courses'
      AND policyname='Active staff can manage courses' AND cmd='ALL'
  ) THEN
    RAISE EXCEPTION 'Synthetic fixture failed to restore legacy courses write policy.';
  END IF;

  RAISE NOTICE 'Synthetic Migration 035 Production drift fixture installed.';
END;
$fixture_assert$;
