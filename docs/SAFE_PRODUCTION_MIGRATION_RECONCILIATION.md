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
