# Supabase Auth integration — staged verification

## Current-state finding

The React application still uses `src/lib/db/store.ts` as a browser-local demo database. Login, registration, profile state, and feature data are not yet backed by Supabase Auth/Database. A Supabase client exists, but the current auth forms do not use it.

The repository's checked-in SQL migrations describe only the original 11-table schema. The live database audit reports 18 public tables, so the migration history is incomplete relative to production.

## Live Auth/security findings (read-only audit)

The live project already has an active Auth profile-creation path:

- `auth.users` trigger `on_auth_user_created` calls `public.handle_new_auth_user()`.
- That function implements the existing student/teacher registration flow and creates teacher application records where applicable. It must not be overwritten with a generic student-only handler.
- `public.profiles` has an active `profiles_guard_role_status` trigger calling `public.guard_profile_role_and_status_changes()`.
- `notice_comments` already has a SELECT policy targeted to `authenticated`.

The migration in this branch therefore performs verification only. It does not replace existing functions, triggers, or policies. It fails closed if the expected live security objects are missing.

## Phase 1 in this branch

`003_auth_security_baseline.sql` verifies that the existing Auth trigger, profile role/status guard, and authenticated-only comment read policy are present. It deliberately makes no schema or policy changes.

CI tests that the verification migration preserves the expected trigger-to-function bindings and exercises a simplified guard fixture in isolated PostgreSQL. The fixture is a regression harness, not an execution of the production function; production behavior still requires staging tests against the actual Supabase project.

This migration is **not applied to production** by this PR.

## Mandatory pre-deployment checks

1. Inspect the full definitions of `handle_new_auth_user()`, `guard_profile_role_and_status_changes()`, and the teacher-application synchronization triggers.
2. Test student and teacher registration on a staging Supabase project, including email confirmation enabled/disabled.
3. Verify newly registered accounts remain pending and cannot access privileged functions until approved.
4. Verify self-service profile updates cannot change role/status, including direct REST API attempts.
5. Verify anonymous users cannot read comments and authenticated users see only comments on published notices (unless authorized admin).
6. Reconcile the 18-table live schema into versioned migrations before any future schema changes.

## Phase 2 — frontend cutover (not included)

The app cannot safely switch only the login form to Supabase while feature modules continue using localStorage. That would create mixed identities and misleading persistence. The complete cutover must migrate the data layer as one coordinated change:

- Replace local demo authentication with Supabase Auth `signInWithPassword`, `signUp`, `signOut`, and `onAuthStateChange`.
- Load profiles from `public.profiles`; never trust a role supplied by browser storage or user metadata.
- Remove bundled demo passwords and password fields from browser-side profile objects.
- Replace localStorage persistence feature-by-feature with Supabase queries that honor RLS.
- Reconcile live-only tables into versioned migrations before using them from the client.
- Add Realtime subscriptions only after table schema, RLS, grants, and UI lifecycle are verified. Never publish sensitive profile, attendance, or audit records.

## Data safety

- No production database, Auth users, Storage objects, or deployment settings are changed by this branch.
- Do not apply the migration until staging checks pass and a fresh encrypted backup is verified.
- The local demo dataset is not production data and must not be silently imported into Supabase.
