-- Verify the existing Supabase Auth security baseline without replacing it.
-- The live project already has an Auth-to-profile trigger and a profile guard.
-- Replacing either would overwrite the student/teacher registration workflow.
BEGIN;

DO $verify$
BEGIN
  IF to_regprocedure('public.handle_new_auth_user()') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM pg_trigger
       WHERE tgrelid = 'auth.users'::regclass
         AND tgname = 'on_auth_user_created'
         AND NOT tgisinternal
         AND tgenabled <> 'D'
         AND tgfoid = to_regprocedure('public.handle_new_auth_user()')
     ) THEN
    RAISE EXCEPTION
      'Expected active auth.users trigger on_auth_user_created was not found; inspect the live Auth registration flow before proceeding.';
  END IF;

  IF to_regprocedure('public.guard_profile_role_and_status_changes()') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM pg_trigger
       WHERE tgrelid = 'public.profiles'::regclass
         AND tgname = 'profiles_guard_role_status'
         AND NOT tgisinternal
         AND tgenabled <> 'D'
         AND tgfoid = to_regprocedure('public.guard_profile_role_and_status_changes()')
     ) THEN
    RAISE EXCEPTION
      'Expected active profiles_guard_role_status trigger was not found; inspect profile role/status protections before proceeding.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notice_comments'
      AND policyname = 'Authenticated users can read comments on accessible notices'
      AND cmd = 'SELECT'
      AND 'authenticated' = ANY (roles)
  ) THEN
    RAISE EXCEPTION
      'Expected authenticated-only notice_comments SELECT policy was not found.';
  END IF;
END;
$verify$;

COMMIT;
