# Supabase Auth cutover — dependency inventory

Status: planning and implementation groundwork only. This branch is isolated from production.

## Verified current architecture

- `src/lib/supabase/client.ts` creates a Supabase client with persisted sessions and token refresh.
- The active application entry point (`src/App.tsx`) initializes the current user from `dbStore.getCurrentUser()`, subscribes to the local store, and logs out through `dbStore.logout()`.
- `LoginForm` authenticates against `dbStore.login()` and contains a quick-demo account selector.
- `RegisterForm` calls `dbStore.registerStudent()` and writes the resulting user to the local current-user store.
- `UserProfile` includes a browser-side `password` field and demo verification fields. These must not be carried into the Supabase profile model.
- `UserRole` currently permits only `student | admin`; the live database supports teacher applications/teacher workflows, so the frontend role model is incomplete.
- `dbStore` is also used by feature modules, not just authentication. A login-only cutover would create mixed local/remote identities and inconsistent persistence.

## Confirmed local-store consumers

- Application/session state: `src/App.tsx`
- Public data: `src/components/public/HomePage.tsx`
- Student/admin dashboards: `src/components/student/StudentDashboard.tsx`, `src/components/admin/AdminDashboard.tsx`
- Notices and comments: `src/components/notices/NoticeList.tsx`, `src/components/notices/NoticeDetail.tsx`
- Attendance: `src/components/admin/AttendanceManager.tsx`, `src/components/admin/AttendanceReports.tsx`
- Student administration: `src/components/admin/StudentManagement.tsx`
- Department settings: `src/components/admin/DepartmentSettings.tsx`
- Class chat: `src/components/chat/ClassChatView.tsx`
- Routine and study materials: `src/components/routine/ClassRoutineView.tsx`, `src/components/materials/StudyMaterialsView.tsx`
- Account flows: `src/components/auth/LoginForm.tsx`, `src/components/auth/RegisterForm.tsx`, `src/components/auth/EmailVerificationModal.tsx`
- Profile/security: `src/components/common/ProfileEditModal.tsx`, `src/components/common/ChangePasswordModal.tsx`

## Security constraints for implementation

1. Never trust role, status, or approval state from localStorage or signup metadata. Resolve authorization from `public.profiles` and enforce it with RLS.
2. Preserve the existing live `auth.users` trigger `on_auth_user_created` and function `public.handle_new_auth_user()`. It handles both student and teacher account flows; do not replace it with a student-only trigger.
3. Preserve `public.guard_profile_role_and_status_changes()` and its active trigger. Do not allow browser-side role/status mutation.
4. Keep teacher applications pending until the existing authorized approval flow changes their state.
5. Do not migrate seeded demo users or passwords into Supabase Auth.
6. Do not remove the local demo data store until every feature consumer has a replacement and regression tests.
7. Do not add sensitive tables (profiles, attendance, audit logs) to Realtime publication without a separate RLS/grants review and a real UI subscription requirement.
8. No production SQL, Auth-user changes, Storage changes, deployment-setting changes, or merge is part of this branch.

## Implementation sequence

- Stage A: define database-aligned role/profile types and a typed Supabase Auth/profile adapter; add unit-level tests for profile mapping and fail-closed handling.
- Stage B: implement sign-in, sign-up metadata, session restoration, sign-out, password reset, and auth-state lifecycle while preserving existing UI.
- Stage C: migrate each feature data domain from `dbStore` to Supabase queries that rely on RLS; retain a clearly isolated demo mode only if needed for local previews.
- Stage D: remove demo credentials and password/OTP fields from browser-side profile models; replace simulated email/phone OTP with provider-backed verification or remove the misleading UI.
- Stage E: run build, type checks, isolated database/RLS tests, and staging-only end-to-end tests before requesting approval for any production cutover.

## Required live-schema verification before Stage B

The precise argument names and required metadata for `public.handle_new_auth_user()`, the full `public.profiles` column set, teacher application columns, and email-confirmation behavior must be verified against the actual function/schema. The client registration payload must match those definitions exactly. Do not guess these fields or modify the live function.


## Additional schema-drift blocker confirmed from checked-in migrations

- The checked-in `001_initial_schema.sql` constrains `profiles.role` to `student | admin` and defaults new profiles to `active`.
- The live database audit shows the newer teacher application/teacher role workflow and a pending-registration path. The checked-in migration is therefore not a reliable representation of the live production schema.
- The checked-in `002_rls_policies.sql` also contains older policies that do not represent the full live RLS policy set.
- Consequently, do not apply old migrations to production as a way to "sync" the schema. First produce a read-only schema contract from the live database, reconcile migration history, and test changes against a separate staging project.
- Frontend role normalization must explicitly account for the actual live role values (including teacher and department/super-admin roles where applicable) rather than mapping every non-student user to admin.


## Progress checkpoint (2026-12-09)

- [x] Create isolated implementation branch.
- [x] Inventory current local authentication and all confirmed `dbStore` consumers.
- [x] Record the mismatch between checked-in initial migrations and the newer live schema.
- [x] Add a guarded Supabase Auth session service for password sign-in, session restoration, sign-out, password-reset request, and auth-state subscription.
- [x] Profile loading uses an explicit column allowlist and rejects unknown role/status values; inactive/pending accounts are signed out and denied app access.
- [ ] Verify exact live signup metadata contract and confirmation settings.
- [ ] Implement student/teacher signup without changing the existing production trigger.
- [ ] Wire the new session service into the app and migrate feature data away from localStorage.
- [ ] Add and pass automated tests for profile mapping, role/status denial, Auth lifecycle, and RLS.
- [ ] Request review/approval before merge or production cutover.

The new service is groundwork only and is not yet connected to the live UI. Existing login/register behavior remains unchanged on main and in the deployed portal.
