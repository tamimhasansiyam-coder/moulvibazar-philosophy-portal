# Migration 035 Repair-Forward Plan

Status: **Draft planning document — no SQL migration is included or authorized for Production**
Baseline: PR #61 head `de343639e73c93026aabb34d6ba6cbd021d764eb`
Production project: `vhwoehyydvgkkooozzrt`
Prepared: 2026-12-11

## Executive decision

Production is in a mixed state relative to migration 035. Do **not** replay migration 035, do not insert a migration-ledger row for it, and do not run any repair SQL on Production as part of this plan.

A future repair must be a new, forward-only migration. It must inspect live object definitions and apply only missing or corrected effects. The current document is a reviewable plan, not an executable migration.

## Evidence gathered

The checked-in source is `supabase/migrations/035_initialize_department_settings_and_session_years.sql`.

The read-only Production inspection confirmed the following:

| Area | Production observation | Required treatment |
|---|---|---|
| `academic_sessions` columns | `available_years`, `start_date`, `end_date`, `notes`, `is_current` exist | Verify types, nullability, defaults and exact constraints before any change |
| Session constraints | `academic_sessions_available_years_check` exists | Compare full definition; also verify date-range and notes-length checks |
| `attendance_settings` | singleton unique index exists; one row had previously been observed | Preserve current row and values; never reseed/overwrite |
| `ensure_department_settings()` | exists and is SECURITY DEFINER | Compare full body, ACL, search_path and side effects against migration |
| `manage_academic_session_v2(...)` | exists and is SECURITY DEFINER | **Critical drift:** live function currently permits `teacher`, while migration 035 source restricts session management to `department_admin` and `super_admin` |
| `validate_course_offering_session_year()` | exists; trigger function | Verify trigger binding, enabled state, body, and ACL |
| `guard_department_academic_configuration_write()` | absent | Create only after role-helper semantics and table scope are verified |
| `update_teacher_general_settings(JSONB)` | absent | Create only after confirming intended teacher allowlist and target columns |
| Three department-admin write-guard triggers | absent in the inspected inventory | Verify all target tables and existing triggers before creating |
| `courses` RLS | legacy `Active staff can manage courses` policy was observed | Remove/replace only after proving no other permissive policy preserves teacher writes |
| `profiles` / teacher policies | Production definitions differ from portions of the draft source | Compare policy-by-policy; preserve the approved teacher read access to student records and the private Super Admin boundary |

The live `manage_academic_session_v2` finding is especially important: unlike the checked-in migration's intended authorization, its current body allows active teachers to save, archive, restore, and delete academic sessions. This must be treated as a privilege discrepancy, not assumed harmless because table RLS exists: SECURITY DEFINER code can bypass ordinary table RLS.

## Repair-forward work packages

### RF-1 — Freeze and verify the baseline

1. Capture a fresh schema-only snapshot and exact definitions of the affected policies, functions, triggers, indexes, constraints and ACLs.
2. Record object identity/signatures and dependencies. Do not export student, teacher, attendance or other personal rows to GitHub.
3. Re-run the inventory immediately before any future migration; Production may have changed since this snapshot.

### RF-2 — Authorization correction

1. Confirm the canonical role helper (`is_department_admin()`) and its behavior for active Department Admin and designated Super Admin identities.
2. Correct `manage_academic_session_v2` so only active Department Admin and designated Super Admin can manage sessions, matching the checked-in migration's intent. Teachers must not gain session create/update/archive/restore/delete through this RPC.
3. Audit all EXECUTE grants for the function. Revoke PUBLIC/anon; retain authenticated only if the function performs its own authorization checks.
4. Verify every operation (`save`, `archive`, `restore`, `delete`) under teacher, Department Admin, Super Admin, anonymous and inactive identities.
5. Check whether any other SECURITY DEFINER RPC provides an alternate path to modify courses, academic sessions or course offerings.

### RF-3 — Course and academic configuration write guards

1. Enumerate every permissive policy on `courses`, `academic_sessions` and `course_offerings`. PostgreSQL permissive policies are OR-combined.
2. Remove legacy/split policies only when their exact names and semantics are confirmed. Install one least-privilege Department Admin/Super Admin write policy per intended command.
3. Add a trigger guard only after confirming `is_department_admin()` includes the designated Super Admin as intended.
4. Guard INSERT, UPDATE and DELETE on the three configuration tables. Ensure the trigger fails closed when `auth.uid()` is null or the role helper returns false.
5. Verify triggers are enabled, attached exactly once, and do not block trusted migration/owner maintenance unexpectedly.

### RF-4 — Teacher general settings RPC

1. Confirm all six allowlisted fields exist on `site_public_info`: `contact_address`, `office_phone`, `public_email`, `office_hours`, `help_label`, `help_url`.
2. Verify the function validates JSON object shape, field allowlist, value types, lengths, HTTPS URL and email format.
3. Ensure only an active teacher can invoke it; it must not permit edits to department name, head of department, attendance settings, or unrelated columns.
4. Preserve audit logging and verify the audit actor and updated-field list.
5. Revoke PUBLIC/anon/service_role and grant authenticated only after function-body authorization is verified.

### RF-5 — Preserve current data

- Do not insert a default attendance-settings row if any row already exists.
- Do not overwrite department settings, site public information, session names, available years, dates or notes.
- Do not update student profiles as part of this repair.
- Do not rewrite audit history.
- Do not delete legacy objects until dependency and application usage checks are complete.

## Required disposable-database tests

Run against a fresh local Supabase instance with the full checked-in migration chain, plus a separate synthetic fixture reproducing the observed Production drift. No Production personal data may be copied.

| Test | Teacher | Department Admin | Super Admin | Anonymous |
|---|---:|---:|---:|---:|
| Manage academic sessions (all four actions) | DENY | ALLOW | ALLOW | DENY |
| Write courses | DENY | ALLOW | ALLOW | DENY |
| Write course offerings | DENY | ALLOW | ALLOW | DENY |
| Teacher general settings RPC | ALLOW (allowlisted fields only) | DENY unless separately authorized | DENY unless separately authorized | DENY |
| Read student fields needed for attendance | ALLOW per approved policy | ALLOW | ALLOW | DENY |
| Modify attendance history | DENY | ALLOW | ALLOW | DENY |

Additional assertions:

- Missing/inactive profiles fail closed.
- A teacher cannot bypass restrictions by calling SECURITY DEFINER RPCs directly.
- No duplicate or overlapping permissive policy accidentally broadens writes.
- Function ACLs, `search_path`, SECURITY DEFINER status and trigger bindings match the intended contract.
- Existing data row counts and representative non-sensitive configuration values are unchanged by migration.
- Full migration replay, SQL contract tests, attendance synthetic E2E, TypeScript and production build all pass.

## Release gates

This repair is not ready for Production until all are true:

1. Exact object-by-object comparison and schema snapshot are reviewed.
2. The live teacher privilege discrepancy in `manage_academic_session_v2` is resolved in a disposable environment.
3. The `courses` legacy permissive policy and all alternate write paths are reconciled.
4. Database and Storage restore have both passed in an isolated environment.
5. Auth redirect allowlist and Storage policies are independently checked.
6. A second reviewer approves the final migration and rollback/forward-recovery plan.
7. The user gives separate explicit approval for any Production migration.

## Explicit non-actions

- No Production DDL/DML/GRANT/REVOKE/RLS changes.
- No migration-ledger edits.
- No migration 035 replay or "mark applied" action.
- No Supabase branch/project creation that could incur charges.
- No PR merge, deployment, user/account changes or backup-setting changes.
