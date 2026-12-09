# Supabase Auth integration — staged migration

## Current-state finding

The current React application still uses `src/lib/db/store.ts` as a browser-local demo database. Login, registration, profile state, and feature data are not yet backed by Supabase Auth/Database. A Supabase client exists, but the current auth forms do not use it.

The repository's two SQL migrations define only the original 11-table schema. The live database audit reports additional tables, so the checked-in migrations are not a complete representation of production.

## Phase 1 in this branch

`003_auth_security_baseline.sql` prepares a conservative database-side foundation:

- Leaves the existing `public.is_admin()` implementation untouched until the live role model is audited, avoiding accidental removal of super-admin or department-admin permissions.
- Creates a trigger function that creates new Auth profiles as `student` + `pending`; it never accepts role/status from user metadata.
- Installs the Auth trigger only if a trigger with the chosen name does not already exist.
- Adds a trigger preventing a user from changing their own role or status.
- Restricts notice-comment reads to authenticated users while preserving published-notice visibility rules.

This migration is **not applied to production** by this PR.

## Mandatory pre-deployment checks

1. Compare the live definitions of `public.is_admin()`, all triggers on `auth.users` and `public.profiles`, and the current `notice_comments` policies.
2. Confirm whether an existing Auth-to-profile trigger already creates profiles. If it does, reconcile its behavior rather than installing a second profile-creation path.
3. Test signup with email confirmation enabled and disabled on a staging Supabase project.
4. Verify that a newly registered account is pending and cannot access student/admin-only features until approved.
5. Verify that a student cannot change `role` or `status` through the REST API, even by bypassing the UI.
6. Verify that anonymous users cannot read comments, while authenticated users can read comments only on published notices (admins may read all).
7. Run the existing build/type checks and end-to-end auth tests.

## Phase 2 — frontend cutover (not included in this database-only change)

The app cannot safely switch only the login form to Supabase while its feature modules continue to use localStorage. That would create mixed identities and misleading persistence. The complete cutover must migrate the data layer as one coordinated change:

- Replace local demo authentication with Supabase Auth `signInWithPassword`, `signUp`, `signOut`, and `onAuthStateChange`.
- Load the profile from `public.profiles`; never trust a role supplied by browser storage or user metadata.
- Remove bundled demo passwords and password fields from browser-side profile objects.
- Replace localStorage persistence for each feature with Supabase queries, honoring RLS.
- Reconcile live-only tables (teacher directives, inquiries, teacher chat sessions, and any other audited tables) into versioned migrations before using them from the client.
- Add Realtime subscriptions only after the relevant table schema, RLS, grants, and UI lifecycle are verified. Do not publish profiles, attendance records, audit logs, or other private records.

## Data safety

- No production database, Auth users, Storage objects, or deployment settings are changed by this branch.
- Do not apply the migration until the pre-deployment checks pass and a fresh encrypted backup is verified.
- The local demo dataset is not production data and must not be silently imported into Supabase.
