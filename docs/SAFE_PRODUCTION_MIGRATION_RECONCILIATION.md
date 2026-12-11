# Safe Production Migration Reconciliation

Status: **Draft runbook — read-only planning only**  
Last reviewed: 2026-12-11

## Current verified state

- The Production Supabase migration ledger contains five entries: migrations 024–028.
- The repository contains migrations 001, 002, and 004–036 on the current stacked PR line. There is no checked-in migration 003.
- Migration 029 is absent from the remote ledger although its split academic-session policy state was previously observed in Production.
- Production contains a mixture of objects from older migrations and part of migration 035. Several academic_sessions columns, indexes, and functions exist, but migration-035 write-guard triggers and the teacher general-settings RPC are absent.
- The live academic_sessions policy inventory still includes the legacy "Active staff can manage courses" policy.
- Migrations 030–036 are draft PR changes and must not be marked applied merely because their files exist in Git.
- Migration 037 in this branch is also a draft and has not been applied to Production.

The live database is therefore a **mixed schema state**. Neither the remote ledger nor a list of present-day objects is sufficient to reconstruct its history.

## Non-negotiable safety rules

1. Do not run supabase db push, supabase migration up, or bulk migration repair against Production during reconciliation.
2. Do not insert or update rows in supabase_migrations.schema_migrations manually.
3. Do not mark a migration as applied based only on its filename, a few matching columns, or a successful local replay.
4. Do not replay old migrations that contain seed/data mutations until their data effects have been separately reconciled.
5. Keep experiments on a disposable local Supabase instance or isolated database restored from a verified backup.
6. Capture a schema-only snapshot; do not export Production account, student, attendance, or other personal rows into CI or this repository.
7. No Production action is authorized by this runbook. Any eventual repair requires separate explicit approval after review.

## Required inventory

Use supabase/diagnostics/production_migration_ledger_snapshot.sql with a read-only database connection. It returns:

- remote migration ledger rows;
- public table columns and defaults;
- constraints and indexes;
- function security mode, search_path, and effective role privileges;
- trigger bindings;
- RLS policy definitions;
- migration-035-related objects.

Store output in a controlled location, not in Git. The script contains SELECT statements only.

## Reconciliation method

### Phase A — establish a trustworthy baseline

1. Take and verify a fresh encrypted database backup and a separate Storage-object backup. Confirm that the recovery key is held outside GitHub and that restore has passed in a disposable environment.
2. Export a schema-only snapshot with Supabase CLI. Keep Production row data out of the export and repository.
3. Compare the snapshot against each migration in order. For every migration, record:
   - objects created, altered, or dropped;
   - policies, grants, triggers, and function definitions;
   - data/seed side effects;
   - whether every effect is present and semantically identical;
   - whether later migrations superseded or modified those effects.
4. Have a second reviewer independently verify each proposed ledger decision.

### Phase B — classify each migration

Use only these outcomes:

- **Verified applied:** every durable schema and privilege effect is present and semantically equivalent, and any data side effects are independently accounted for.
- **Not applied:** none of its effects are present and it is safe to apply after dependency review.
- **Partially applied / drifted:** some effects exist, others do not, or definitions differ. This requires a dedicated forward-repair migration; never mark it applied.
- **Superseded:** a later migration intentionally replaced its effect. Record the exact replacement and verify it.
- **Not applicable:** the file is absent or explicitly excluded from the deployed migration lineage.

Migrations 001–023 and 029 must be individually classified; do not assume they are all applied. The absent migration 003 is not to be invented. Existing ledger entries 024–028 should remain untouched unless a separate audit proves the ledger itself is wrong.

### Phase C — repair the ledger only after the baseline is proven

- Use Supabase CLI's migration-repair mechanism only for individually verified versions and only after a reviewed change plan exists.
- Do not use direct SQL inserts into the internal ledger.
- Do not mark migrations 030–037 applied as part of historical reconciliation: they are candidate changes, not evidence of prior Production application.
- Migration 035 is partially present in Production. Treat it as drifted until its missing and conflicting objects are reconciled. Do not replay it and do not mark it applied.
- Apply any required forward repair as a new, separately reviewed migration after the baseline is trustworthy.

## Migration 035-specific blockers

Before a forward repair can be authored, compare the exact live definitions and ownership of:

- academic_sessions.available_years, start_date, end_date, notes, and is_current;
- academic_sessions_single_current_uidx and attendance_settings_singleton_uidx;
- ensure_department_settings();
- manage_academic_session_v2(...);
- validate_course_offering_session_year() and its trigger;
- the missing guard_department_academic_configuration_write() function and its triggers;
- the missing update_teacher_general_settings(JSONB) function and its grants;
- the legacy Active staff can manage courses policy and all overlapping course policies.

The correct repair may be a small forward migration rather than replaying 035. Do not infer required SQL until the complete live function bodies, trigger bindings, constraints, and policy expressions have been compared.

## Security privilege remediation

Migration 037 proposes a narrow privilege correction:

- remove direct API EXECUTE access to public-schema trigger functions from PUBLIC, anon, authenticated, and service_role;
- remove PUBLIC/anon EXECUTE on the three role helpers while explicitly retaining authenticated EXECUTE;
- preserve anon access to get_public_portal_stats();
- assert effective privileges after the change.

It does not alter function bodies, RLS policies, table grants, or data. It is tested against a fresh local migration chain and must not be applied to Production until the ledger/schema baseline is reconciled and the complete trigger inventory has been reviewed.

## Release gates

- [ ] Schema-only Production snapshot reviewed and stored securely.
- [ ] Every migration 001, 002, 004–029 individually classified.
- [ ] Migration-035 partial state reconciled by forward-only plan.
- [ ] PRs 030–037 tested together on disposable Supabase.
- [ ] Function and table privilege matrix tested for anon, authenticated, service_role, and each application role.
- [ ] Backup and Storage restore both pass in isolation.
- [ ] Auth Site URL and Redirect URL allowlist verified in Supabase Dashboard.
- [ ] Independent reviewer approves the migration repair plan.
- [ ] Explicit Production approval obtained before any remote action.


## 2026-12-11 read-only audit addendum: migrations 001–029

### Direct Production evidence

The remote ledger contains exactly five rows:
- `20261210060207 / managed_course_catalog_024`
- `20261210060215 / academic_session_management_025`
- `20261210060224 / normalized_course_offerings_026`
- `20261210060232 / attendance_course_offerings_027`
- `20261210070738 / grant_admin_update_site_public_info` (the 028-equivalent entry)

The Production catalog currently has these relevant verified effects:
- Migration 029's two SELECT policies exist with the expected predicates: `Anyone can view active academic sessions` for anon/authenticated and `Authenticated staff can view all academic sessions` for authenticated.
- Migration 016's replacement comments policy exists for anon/authenticated. The old 002/003 policy name does not exist.
- Auth-user creation, profile role/status guard, teacher-application sync, Developer bootstrap immutability, notice-comment authorship, academic-content authorship, chat authorship, chat edit guard, offering validation, catalog-delete/identity guards and homepage-stat broadcast triggers are present.
- Realtime publication includes notices, class routines, study materials, attendance settings, courses, attendance sessions, teacher chat sessions, class chat messages and teacher directives.
- Both seven- and eight-argument attendance RPC overloads exist. Migration 027 revokes client EXECUTE from the seven-argument overload and grants the eight-argument offering-aware overload to authenticated; do not drop the legacy overload without dependency review.
- The live `sync_auth_user_email_to_profile()` updates both `profiles` and `teachers`; migration 014's checked-in body updates only `profiles`. Record this as function drift, not exact equivalence.
- The legacy `Active staff can manage courses` policy remains on `academic_sessions`; it must be reconciled with the two 029 SELECT policies and migration-035 policy state.

### Git provenance and per-migration disposition

| Migration | Git provenance | Evidence-based disposition |
|---|---|---|
| 001 | Main; imported with 002 in `6066b697` (2026-12-08). | Initial core objects now exist in evolved form. No ledger proof; later changes are extensive. Baseline not individually proven applied. |
| 002 | Same import commit as 001. | RLS enabled, but original policies were replaced/narrowed by later migrations. Superseded/modified; not a current-state replay candidate. |
| 003 | Not on Main; recovered from `supabase-auth-security-phase1`, commit `bb8070f` (2026-12-09). | Verification-only DO block. Auth trigger and profile guard exist; old comments policy is superseded by 016. Do not add to Main or mark applied based on this evidence. |
| 004–014 | Introduced in Auth batch commit `d571e58` (2026-12-09). | Teacher directory, settings, role hierarchy, teacher applications, profile hardening, bootstrap state, site info and self-service profile effects exist in evolved form. Exact historical application is not proven by the batch commit. 005's settings row origin is unproven. 006/007/012 are superseded by later role/privacy changes. 014 has the email-sync function drift noted above. |
| 015 | Main; multi-commit hardening sequence on 2026-12-09; current file blob `726557b8`. | Designated Developer binding, bootstrap immutability, role helpers, profile guard and restrictive privacy policy exist. Strong evolved object match; complete body/provenance comparison remains open. |
| 016 | `53f5c7f2` (2026-12-09, PR #18). | Notices/comments persistence and author metadata trigger exist. Its public comments policy intentionally supersedes the old policy checked by 003. |
| 017 | `7a0830fd` (2026-12-09). | Attendance RPC exists in legacy seven-argument and current eight-argument forms; later modified by 027. |
| 018 | `a0a9ea8b` (2026-12-09). | Academic-content author function/triggers exist; later offering-validation changes extend them. |
| 019 | `32a9acaa` (2026-12-09, PR #23). | Chat sessions/messages/directives/inquiries, RLS policies, grants and author metadata triggers exist. |
| 020 | `accbd6ef` and `670c2a21` (2026-12-09). | Aggregate stats RPC, broadcast function/triggers and publication membership exist. Preserve anon EXECUTE on the public aggregate RPC. |
| 021 | `a56c77e1` (2026-12-09). | Chat tables are in Realtime publication; RLS is enabled and anon SELECT is absent. |
| 022 | `87183e6f` (2026-12-09). | edited_at, own-message UPDATE policy and guard trigger/function exist. |
| 023 | `e5868b2c` (2026-12-09). | delete_chat_session(uuid) exists with authenticated access. |
| 024–027 | Consolidated academic catalog commit `28a5a42e` (2026-12-10). | Matching ledger entries and core catalog/session/offering/attendance effects exist. Exact full body and data-effect equality still requires schema-only snapshot comparison. |
| 028 | `9a0e5593` (2026-12-10). | Authenticated UPDATE grant exists; ledger row uses a different but corresponding name. Confirm exact version/file mapping from deployment records. |
| 029 | Same commit `9a0e5593`. | Both expected read policies and predicates exist, but no ledger row. Live policy state does not prove migration execution. |

**Important:** This is a structural/provenance audit, not yet a complete cryptographic or semantic schema snapshot comparison. Object presence does not prove migration execution; no missing ledger row is to be repaired from this table alone. Migrations 001–023 and 029 remain unresolved for ledger purposes pending exact function/constraint/grant/data-effect comparison and independent review.

## Preview / Production RPC compatibility audit — 2026-12-11

A read-only investigation of the PR #60 Preview reported this runtime error:

`Could not find the function public.get_attendance_student_roster(p_limit, p_offset) in the schema cache`

The Preview build uses the Production Supabase project as its backend. This is therefore not merely a stale browser build: the requested RPC was checked directly in Production's `pg_proc` catalog and is absent.

### Confirmed missing RPC contracts

The PR #60 source tree calls the following functions, but none were found in the Production `public` schema during the read-only check:

| Frontend RPC | Source migration | Usage |
|---|---|---|
| `get_attendance_student_roster(INTEGER, INTEGER)` | 031 | Attendance marking roster |
| `get_student_management_page(TEXT, TEXT, TEXT, INTEGER, INTEGER)` | 031 | Student management list/export |
| `update_student_profile(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)` | 031 | Student profile/status updates |
| `get_attendance_report(TEXT, TEXT, UUID, TEXT, INTEGER, INTEGER)` | 032 | Attendance reports |
| `get_attendance_dashboard_summary()` | 032 | Admin dashboard attendance summary |
| `get_attendance_session_summaries(UUID[])` | 032 | Attendance session summaries |

The corresponding migration files exist on the PR #60 source line. The Production migration ledger currently contains only the five previously recorded entries for 024–028; it has no entries for 031 or 032. This strongly indicates a Preview-code / Production-schema contract mismatch. The error names `p_limit` and `p_offset`, which match the two-argument signature in migration 031.

### Disposition and safety

- Do not solve this by granting direct client access to `profiles` or `attendance_records`; the RPCs intentionally provide bounded, role-checked access.
- Do not apply migrations 031 or 032 directly to Production as a quick fix. The wider Production ledger/schema drift and partially applied migration 035 still require reconciliation.
- Do not mark 031/032 as applied based only on the files existing in Git.
- Reproduce and validate the migration chain on a disposable Supabase/Postgres environment using schema-only fixtures and synthetic rows.
- The Preview environment must be pointed at an isolated test backend before database migrations can be exercised safely. Until then, Preview UI checks that invoke these RPCs are blocked by the shared Production backend.
- After the migration chain and grants are independently reviewed, request separate explicit approval for any Production repair/release.

This audit is read-only. No Production schema, ledger, account, or row was changed.
