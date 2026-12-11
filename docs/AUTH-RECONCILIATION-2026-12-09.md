# Authentication Reconciliation: Main vs. Supabase Auth Migration

**Date:** 2026-12-09  
**Status:** Investigation branch only; no production changes.

## Superseding status — 2026-12-10

The historical findings below describe the repository state on 2026-12-09. They are not the current state.

- Current `main` **does use Supabase Auth**. `src/App.tsx` restores the profile through `getCurrentAuthProfile()` and subscribes to Supabase Auth state changes; it no longer initializes identity from `dbStore.getCurrentUser()`.
- Current `main` contains `src/lib/supabase/auth.ts`. The login/session flow verifies the designated Developer identity through `is_designated_developer()` before accepting a `super_admin` profile.
- The Auth implementation was reconciled and transplanted through later commits; PR #1 itself is closed and unmerged. Do not describe PR #1 as merged.
- The current production deployment is on commit `bff063f6b57a0955d2db9f9e257acc577f086cc2`; its GitHub build and Cloudflare Pages deployment succeeded on 2026-12-10.
- Supabase Auth cutover code is therefore present on `main`, but this does not remove the separate migration-ledger drift described in `docs/PRODUCTION_MIGRATION_LEDGER_AUDIT.md`. Do not replay migrations 001–023 or 004–014 by filename.
- No statement below that says “current main uses legacy localStorage authentication” or “authentication is not yet migrated on main” should be treated as current; those statements are retained only as historical audit notes.

## Executive finding

The current `main` branch still uses the legacy local-storage authentication flow. Its `src/App.tsx` initializes the current user with `dbStore.getCurrentUser()`, uses `dbStore.logout()`, and routes only the legacy `admin` and `student` roles. The main branch does not contain `src/lib/supabase/auth.ts`.

The `security-auth-migration` branch contains the larger Supabase Auth implementation previously reviewed. Its CI build passed for head commit `90557b961ab9fb6e3c2eed7958cb3646d799233a` (workflow run `48165296647`). This confirms that the branch built in CI; it does not prove production database compatibility or a successful live sign-in.

## Confirmed branch comparison

- Reconciliation branch is based on `main`; it is separate from production and the default branch.
- PR #1 head: `90557b961ab9fb6e3c2eed7958cb3646d799233a`.
- Merge base previously identified: `223f0ce691beddd6fbced72df78c016013157d7f`.
- PR #1 and the seven newer backup/audit files on `main` have no direct changed-file overlap in the comparison performed.
- No direct file overlap is not a semantic compatibility guarantee. In particular, database migrations and role semantics still need reconciliation.

## Main-branch authentication state

The current `main` `src/App.tsx`:

- Initializes the session from `dbStore.getCurrentUser()`.
- Subscribes to local `dbStore` changes.
- Uses `dbStore.logout()` for logout.
- Routes only legacy `admin` and `student` roles.
- Imports no Supabase Auth service and has no server-session restoration.

The main `package.json` already includes `@supabase/supabase-js`, but dependency presence alone does not mean authentication has been migrated.

## PR #1 implementation reviewed

The PR #1 implementation adds Supabase login, student registration, teacher registration, session restoration, password recovery, teacher dashboard, role-aware navigation, and super-admin / department-admin flows.

Important compatibility detail: the application data store remains localStorage-backed for much of the portal. The Auth migration is not a complete migration of notices, attendance, routines, materials, chat, or other portal data to Supabase.

The PR #1 implementation also clears the legacy localStorage auth identity before restoring the server-verified Supabase profile. That is an important security boundary and must be retained if the implementation is adopted.

## Production database: migration caution

A prior read-only production audit found that these objects already exist and are active:

- `auth.users` trigger `on_auth_user_created` bound to `public.handle_new_auth_user()`.
- `auth.users` trigger `sync_auth_user_email_to_profile`.
- `profiles` trigger `profiles_guard_role_status` bound to `public.guard_profile_role_and_status_changes()`.
- `profiles` trigger `profiles_sync_teacher_application`.
- `teacher_applications` table and `site_public_info` table.
- Existing RLS policies for public content, teacher directory, profiles, and admin operations.

The existing `handle_new_auth_user()` supports both student and teacher metadata and creates pending teacher applications. It must not be replaced with a student-only trigger function.

Migration 007 changes role hierarchy / constraints and may convert legacy admin roles. Before applying it, inspect actual production role values and the complete migration effects.

Migration 008 replaces trigger function logic. Before applying it, compare the exact live function definitions and trigger bindings with the migration. Do not apply it merely because the migration file is present.

Migrations 009–014 also require object-by-object comparison with live policies, grants, functions, and triggers. Some related objects already existed in the read-only production audit, so migration history cannot be inferred from object presence alone.

## Safe adoption sequence

1. Keep all work on this reconciliation branch; do not merge or deploy yet.
2. Reconcile PR #1 source against current `main`, preserving newer backup, storage-backup, and audit workflows.
3. Review every changed auth component and every migration; resolve API/type mismatches against current `main`.
4. Add automated tests for role mapping, session restore, legacy localStorage cleanup, teacher registration metadata, and route guards.
5. Run the existing CI build and type-check on the reconciled branch.
6. Prepare a read-only production SQL verification report for each migration prerequisite. It must inspect definitions and role counts without changing data or schema.
7. Only after those checks pass, present a deployment/cutover plan for explicit approval. Production SQL, migration execution, deployment, and merge remain separate approval gates.

## Explicitly not done

- No PR merged or closed.
- No production database schema, function, trigger, policy, role, or user data changed.
- No production Auth setting changed.
- No live login or registration test performed.
- No claim of full disaster-recovery or Auth cutover readiness.

## Current conclusion

Authentication is **not yet migrated on `main`**. PR #1 is a viable implementation candidate with a passing CI build, but it is **not yet approved for merge or production migration**. The next engineering work is source reconciliation and repeatable tests on this isolated branch, followed by read-only database compatibility verification.


## Update after source reconciliation

The Supabase Auth candidate has now been transplanted onto the latest `main` in the isolated branch `auth-reconciliation-main-2026-12-09`.

- 43 files from the Auth candidate were carried over, including the Auth service, registration/login components, role-aware dashboards, and migrations 004–014.
- Current `main` `package.json` and `.env.example` were deliberately preserved rather than replaced by the older PR #1 versions.
- The seven newer backup / storage-backup / restore-test / Realtime-Vault audit files remain present; there was no direct path overlap.
- GitHub compare reports the reconciliation branch is 0 commits behind `main`.
- Draft PR #6 now contains the integrated candidate.
- Current-main CI run `48277382377` completed successfully: dependency installation, TypeScript validation, and Vite production build all passed for head `d571e58b20ce2c350715ee15fb98c4aad027e282`.

This is a source-code integration and CI result only. It does not authorize or establish a production database cutover. The read-only SQL preflight has been prepared but has not yet been executed against production. Migrations 007–014 remain unapplied pending object-by-object live verification and explicit deployment approval.
