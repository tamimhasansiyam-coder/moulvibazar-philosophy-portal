# Production migration ledger audit

Initial audit date: 2026-12-10  
Read-only refresh: 2026-12-11

## Verified facts

- The repository contains migrations 001, 002, and 004 through 029. There is no checked-in 003 migration on main.
- The Supabase migration ledger currently contains five timestamped entries: `20261210060207` (managed_course_catalog_024), `20261210060215` (academic_session_management_025), `20261210060224` (normalized_course_offerings_026), `20261210060232` (attendance_course_offerings_027), and `20261210070738` (grant_admin_update_site_public_info, migration 028).
- Migration 029's split academic-session policies were previously verified in the live database, but migration 029 does not appear in the Supabase migration listing.
- Migrations 001–023 also do not appear in the migration listing, even though their SQL files exist in the repository and corresponding live schema objects are present.
- PR #4 is closed and unmerged. Its proposed migration `003_auth_security_baseline.sql` checks for a `notice_comments` SELECT policy named `Authenticated users can read comments on accessible notices`; that exact policy name was not present in the live policy inventory during the earlier audit. Do not reopen or merge that migration without a fresh schema comparison.

## Attendance report correctness

The report RPC previously returned 0% when a student had no recorded classes, and the UI treated that as an actual attendance failure. The candidate migration now returns NULL for the no-class case, and the report UI displays a neutral “ক্লাসের তথ্য নেই” state. This preserves the distinction between missing attendance data and a genuine 0% attendance result.

## Attendance policy configuration check

A read-only Production query on 2026-12-11 found one `attendance_settings` row with a 75% minimum attendance threshold and a 0.50 late-credit weight. The earlier 2026-12-10 note recording 100% and 0.00 is stale and is superseded by this newer observation. No setting was changed. The Department Admin should confirm the institution's approved threshold and late-credit policy before real attendance records are entered.

## Demo seed data

The default `supabase/seed.sql` on PR #55 is intentionally empty. Do not reintroduce demo courses, attendance settings, notices, routines, teacher names, or student records into the default seed. Historical migration 017 also contains legacy course seed statements and must not be replayed as part of a blind migration push.

PR #58's original demo seed conflicted with PR #55's empty-seed policy. This has now been reconciled on the PR #58 branch: the default seed is empty, and the local CI bootstrap identity is injected only into the disposable runner's copy of migration 015. No demo academic or personal records are inserted by the default seed.

## Capacity verification boundary

A read-only Production query on 2026-12-11 found two active profiles: one Department Admin and one Super Admin. The earlier note recording six profiles is stale. There are currently no Production student or teacher profiles in this count. The candidate code adds server-side filtering, 50-row student-management pages, 500-row attendance/report batches, and bounded attendance-session loading. This is an architectural improvement for the expected 600–700 students, but no synthetic 700-student dataset or concurrent-user load test has been run. PR #58's successful local migration/schema tests are not traffic or load tests. Do not present the portal as having passed a 700-user capacity test. A separate isolated load test should be performed before a large-scale rollout.

A separate remaining scale item is class chat: the current repository loads all chat sessions/directives and all messages for the selected session in one request. That is acceptable for a small initial dataset but may hit the PostgREST row cap or increase load as message history grows. Cursor-based message pagination and an older-message loading UI should be completed before high-volume class chat use.

## Current Developer identity invariant

A read-only Production check on 2026-12-10 confirmed that the Developer bootstrap binding is complete, exactly one active Super Admin exists, and that account matches the immutable bootstrap binding. The existing Teacher Directory and Teacher Application privacy policies were confirmed as RESTRICTIVE. The repository's rollback-only `single_developer_super_admin.sql` regression script also completed without an SQL error. No Developer identifier is recorded in this report.

## Backup workflow audit

- The database backup workflow completed successfully on 2026-12-09. It created an encrypted PostgreSQL custom-format artifact (83,479 bytes) with 90-day retention, and the pg_restore --list step verified that the archive is readable.
- The Storage backup workflow completed successfully, but both its run log and the earlier `storage.buckets` query reported zero buckets. Recheck before relying on this as the current Storage state.
- The backup-restore workflow exists and restores Auth/public schemas into an isolated PostgreSQL container. Its first recorded run (2026-12-09) failed because the isolated database did not have the `auth` schema when `pg_restore` began. A later commit added `CREATE SCHEMA IF NOT EXISTS auth` before restore, but the workflow has not yet been rerun after that correction. The archive-list check is verified; full database restore readiness is therefore not yet claimed.
- The database dump does not include Storage object bytes; the separate Storage workflow handles those. Keep that distinction when planning recovery.
- The database backup schedule was weekly in the earlier audit, so the recovery point objective could be up to seven days. Recheck the current schedule before real attendance and academic records are entered.
- The GPG backup passphrase is essential to recover either artifact. Keep a secure offline copy in a password manager or equivalent; GitHub Actions Secret alone is not a recovery plan if repository access is lost. Never commit the key to the repository.

## Remaining Supabase advisories

The earlier Production advisor snapshot reported no critical findings. It did report:

- Leaked-password protection is disabled in Supabase Auth. This setting was not changed during the audit; it needs a separate Auth configuration/plan review because it can affect password registration and reset behavior.
- Sixteen foreign keys were reported without covering indexes. The candidate migration adds the `attendance_sessions(course_id)` index because the attendance report filters on that column. The remaining candidates were not indexed blindly: their actual query frequency and table size should justify the extra storage and write cost.
- Five indexes were reported as unused. They were not dropped because this database has very little real workload, so usage statistics are not representative.
- Security-definer execution warnings exist for functions that are intentionally exposed to authenticated users and enforce role checks internally. The candidate migration revokes API execution from trigger-only functions and removes anon execution from role helpers; its transactional privilege check left only `get_public_portal_stats()` executable by anon.
- The earlier Production snapshot reported 26 RLS init-plan warnings and 13 overlapping permissive-policy groups. A transactional dry-run of migrations 030–034 was previously reported to reduce both checks to zero without changing Production. Re-run advisors against a reconciled schema before treating that result as current.
- One mutable search_path warning for `guard_chat_message_update` is addressed by migration 033.

These are advisor findings, not all confirmed vulnerabilities. In particular, an unused index or authenticated SECURITY DEFINER RPC is not automatically unsafe; each must be assessed against its actual workload and authorization logic.

## Read-only Production schema refresh — 2026-12-11

The remote migration ledger was queried directly and still contains only the five entries listed above. The live public schema currently contains 20 base tables, including the chat/session/inquiry tables and academic catalog tables. The live schema therefore cannot be reconstructed safely from the remote migration ledger alone.

Several objects associated with PR #57 migration 035 already exist in Production even though migration 035 is absent from the ledger:
- `academic_sessions.available_years`, `start_date`, `end_date`, `notes`, and `is_current` columns;
- `academic_sessions_single_current_uidx` and `attendance_settings_singleton_uidx`;
- nullable `audit_logs.actor_id`;
- `ensure_department_settings()`, `manage_academic_session_v2(...)`, and `validate_course_offering_session_year()`, with the course-offering validation trigger.

However, other migration-035 markers are absent:
- `guard_department_academic_configuration_write()` and its course/session/offering triggers;
- `update_teacher_general_settings(JSONB)`;
- the Department Admin-only course policy introduced by migration 035.

The current live course policy still includes `Active staff can manage courses`. This is evidence of a partially overlapping schema state, not proof that migration 035 was fully applied. The origin and exact definitions of the already-present objects must be established before reconciliation. Do not replay migration 035 blindly.

The live chat tables, `class_chat_messages.session_id`, and the current chat policy names exist, but migration 019 is also absent from the remote ledger. PR #58's changes make migration 019 more robust for fresh local installs; they do not establish that migration 019 should be replayed on Production.

The current Production policy inventory still contains the original profile, teacher-application, teacher-directory, academic-session, and course write policy names. The new PR #55 migrations 030–034 are not applied as a complete set: for example, the new student-management and attendance-summary RPCs are absent, and the attendance-history delete-protection trigger is absent.

## Cross-PR migration ordering and integration blockers

- PR #55 contains migrations 030–034; PR #57 contains migration 035; PR #58 changes historical migration 019 and adds a local-only test harness.
- PR #55's migration 033 alters teacher-application and teacher-directory policies by their existing names. Migration 035 drops and replaces several of those same policy names. Therefore, if these exact migrations are retained, PR #55 migrations 030–034 must run before PR #57 migration 035. Applying 035 first can make migration 033 fail because its target policies no longer exist.
- Migration 030 creates a profile SELECT policy. Migration 035 now explicitly drops that policy before creating the final private-Super-Admin-aware profile policy.
- Migration 033 creates separate “Active staff” course write policies. Migration 035 now explicitly drops all three split INSERT/UPDATE/DELETE policies before creating the Department Admin-only policy; the database trigger remains a second authorization barrier.
- Migration 033 creates split teacher-directory read policies that can expose private active rows. Migration 035 now drops both split read policies before installing the final active-and-non-private public policy. It also removes the split teacher write policies so they cannot OR-bypass the private-row condition.
- PR #55's branch was one commit behind current main at the initial audit; PR #57 and PR #58 were based on current main. PR #55 has now received the missing fresh-install chat schema changes from PR #58's migration 019. A disposable integration branch, `test/combined-migration-reconciliation`, has been assembled from PR #55 plus the reconciled PR #57 migration 035 and PR #58 local test workflow to test the complete migration sequence.
- The default seed conflict between PR #55 and PR #58 must be resolved as described above.

## Deployment blocker

The local migration directory and the remote migration ledger are not reconciled. Do not run a blind `supabase db push`, replay migrations 001–029, or apply candidate migrations 030–035 to Production until the live schema and migration ledger have been reconciled.

A migration file existing in GitHub does not prove it was applied to Production. Likewise, an object existing in Production does not prove the migration that created it is registered in the remote migration ledger.

## Safe reconciliation sequence

1. Capture a schema-only snapshot of the current Production database without copying Production student/account data.
2. Compare every live table, column, constraint, index, function, trigger, grant, and RLS policy against migrations 001–029 and identify the origin of the already-present 035-related objects.
3. Reconcile the migration-019 fresh-install fix and keep the default seed empty; put synthetic fixtures only in test-only scripts.
4. Rebase/update PR #55 against current main.
5. Resolve policy overlaps and the required 030–034-before-035 order.
6. Establish a verified baseline for the existing live schema, then test the complete 001–035 sequence on the free disposable local Supabase CI environment. This is not a substitute for a schema-faithful Production baseline.
7. Run role-matrix, attendance/report, student-history, and teacher-settings tests against the reconciled disposable schema. Verify public, student, teacher, department administrator, and designated Developer access separately.
8. Run synthetic 600–700 student data tests and separate concurrent-user load tests in an isolated environment; do not run traffic tests against Production.
9. Only after all checks pass, request explicit approval before applying any new migration to Production.

## Candidate migrations in PR #55

- 030_profiles_select_privacy_hardening.sql
- 031_student_management_permissions_and_pagination.sql
- 032_attendance_server_side_summaries.sql
- 033_security_and_rls_policy_optimization.sql
- 034_preserve_student_attendance_history.sql

These are draft code changes only. None has been applied to Production as a complete migration set.


## Reconciliation work completed after the initial audit

- PR #58 default `supabase/seed.sql` is now intentionally empty, matching PR #55. The local test harness still injects only the disposable CI bootstrap identity needed before migration 015; it does not write demo courses, notices, attendance settings, or routines.
- PR #55 migration 019 now includes the missing `teacher_chat_sessions`, `student_inquiries`, and `teacher_directives` tables, the `class_chat_messages.session_id` foreign key, indexes, and RLS enablement. This preserves the hardened chat policies while making a clean local database buildable.
- PR #57 migration 035 now removes the profile, course, and teacher-directory permissive policy overlaps introduced by migrations 030 and 033 before applying its final policies.
- A dedicated disposable integration branch combines migrations 001–035 and the local-only CI harness. The full sequence is currently being tested; no result is claimed until GitHub Actions completes.
- These code changes are still unmerged. No Production schema, migration ledger, account, or data was changed.

## Follow-up verification — 2026-12-11

### Disposable migration integration result

- GitHub Actions run [48635669192](https://github.com/tamimhasansiyam-coder/moulvibazar-philosophy-portal/actions/runs/48635669192) passed on the integration branch at commit `01620c1dec2c222e0a8174adff7810252e7a98f1`.
- The disposable local Supabase database successfully applied migrations 001–035, completed `supabase db reset`, and passed the core schema/RLS smoke test.
- This verifies fresh-install SQL ordering and syntax on the disposable database only. It does not reconcile the live Production migration ledger or prove that Production matches the fresh-install schema.

### Current read-only teacher-directory snapshot

- Production contains one teacher-directory row with a non-null profile link.
- There are currently zero active profiles with role `teacher`; the two active profiles are the Department Admin and designated Super Admin.
- One teacher application is marked `approved`.
- The Production teacher table has a unique partial index on `profile_id`, and the profile-approval trigger is present.
- No teacher/profile/application records were changed during this inspection.

### Teacher Directory Sync review

- The existing `sync_approved_teacher_application()` trigger creates or upserts a linked teacher-directory row when a teacher profile transitions to active and a pending application exists.
- PR #57's Teacher Management screen also provides a recovery path for active teacher profiles that have no linked directory row.
- Code review found that editing a linked teacher through the manual details form sent `profile_id: null`, which would sever the account-directory link. PR #57 now preserves `profile_id` on updates and assigns NULL only when creating an account-free manual entry (commit `9312aeeb9b9ee08c049b6fa96e9c4917d09ed46d`).
- A synthetic end-to-end teacher approval/directory sync test has been added to the disposable integration branch. Its result must be checked before claiming Teacher Directory Sync tests have passed.

### Combined PR #55 / #57 review status

- The full 001–035 migration chain now passes on the disposable integration branch.
- PR #55's privacy/RLS, attendance summaries, pagination, and attendance-history changes remain draft. Its SQL role-matrix and write-permission scripts are not currently executed by the local CI workflow; their assumptions about active student/teacher fixtures need explicit synthetic test fixtures before they can provide meaningful role-matrix coverage.
- PR #57's migration 035 deployment workflow is manual-only, restricted to `main`, and requires the exact `APPLY-035` confirmation plus the production database secret. Do not dispatch it as part of this audit.
- The PRs remain unmerged. No Production migration, account, policy, or application data was changed.

### Reconciliation conclusion

The Production migration ledger still contains only the five timestamped entries listed above. Since the live schema includes objects whose creating migrations are missing from the ledger and only some 035 objects are present, a trustworthy baseline reconciliation still requires a schema-only Production snapshot and object-by-object comparison. Do not mark the ledger reconciled and do not run `supabase db push` or replay historical migrations.

### Cross-PR integration findings

- PR #55 and PR #57 both modify `src/App.tsx` and `src/components/teacher/TeacherDashboard.tsx`. PR #55 grants teachers a narrowly scoped Student Management route; PR #57 changes the admin route guard. The PR #57 route guard initially omitted PR #55's teacher exception. PR #57 now preserves the teacher-only `admin-students` route while keeping all other `admin-*` routes restricted (commit `d6f6291f825c501b4990fb51311fe31679846f5b`).
- PR #55 is one commit behind current `main`; update/rebase it before final merge review. PR #57 is based on current `main`.
- PR #55 build, TypeScript validation, and dependency audit passed on its current head. PR #57 build and validation passed on the preceding head; its latest integration-route update is awaiting its new checks.

### Fresh Production advisor observations

The read-only advisor snapshot observed:
- 10 anon-executable and 20 authenticated-executable SECURITY DEFINER function findings. These include intentionally exposed role helpers/RPCs as well as trigger-only helpers; each function requires an authorization review rather than blindly revoking all authenticated execution.
- Legacy `prevent_self_role_escalation()` and `protect_profile_privileges()` functions exist in Production even though they are absent from migrations 001–034. The advisor reports both callable by anon and authenticated roles.
- One mutable search_path warning remains for `guard_chat_message_update()`, one RLS-enabled table has no policies (`super_admin_bootstrap_state`, which is intentionally closed by table grants), 13 overlapping permissive-policy groups, 16 unindexed foreign keys, and three unused-index notices.
- PR #55/PR #57 address some of these findings, but the advisor must be rerun after a schema-faithful reconciliation and any approved deployment. Unused indexes were not removed and foreign-key indexes were not added blindly.

Migration 035 now conditionally revokes the two legacy trigger helpers only when they exist in the target database. This allows clean local migration replay while also closing their direct API execution if the migration is later applied to a Production baseline that contains those legacy functions. This change has been added to PR #57 and the disposable integration branch.

## Fresh combined review — 2026-12-10 20:20 UTC

### Verified disposable integration run

- GitHub Actions run [48638481620](https://github.com/tamimhasansiyam-coder/moulvibazar-philosophy-portal/actions/runs/48638481620) completed successfully on `test/combined-migration-reconciliation`.
- Migrations 001–035 applied successfully to a disposable local Supabase database.
- Core schema/RLS smoke checks and the synthetic teacher signup → pending application → approval → linked directory row test all passed.
- The local Supabase services stopped successfully. No hosted Supabase Production database was used by this workflow.
- This proves the checked-in migration chain can build a fresh local database. It does not prove that Production is equivalent to that clean schema.

### Fresh read-only Production policy-name discrepancy

A new read-only inspection of `pg_policies` found that Production's `attendance_sessions` SELECT policy is named `Active users can view attendance sessions`. The clean-install migration 002 instead creates `Authenticated users can view attendance sessions`. Migration 033 previously used `ALTER POLICY` against only the clean-install name, which would fail on the observed Production schema.

This is a confirmed migration compatibility blocker. Migration 033 has now been hardened on both PR #55 and the disposable integration branch: it drops both known policy names (and the old admin ALL policy) before creating one canonical authenticated SELECT policy. The combined migration workflow must pass again on this updated commit before the change is considered verified.

The same read-only Production inventory still shows the legacy `Active staff can manage courses` policy, while migration 035 expects to replace it with the Department Admin-only policy. Migration 035 also has to be assessed against the other already-present partial 035 objects listed above; do not apply it blindly.

### Current PR review and test gaps

- PR #55's most recent pre-reconciliation TypeScript/build and dependency-audit checks passed at commit `ac444fb6935f7115b67c2352cbc2aa56e63addb4`. The attendance policy compatibility fix is newer and requires fresh CI results.
- PR #57's TypeScript/build checks passed at commit `d6f6291f825c501b4990fb51311fe31679846f5b`. Its migration 035 must follow PR #55 migrations 030–034 because 035 replaces policies that 033 creates.
- PR #55 includes separate role/privacy, write-permission, attendance-retention, and security-policy SQL regression scripts. The role/privacy, write-permission, and attendance-retention scripts are still not executed by the disposable workflow and are not evidence of passing role-matrix or write-permission tests; they need synthetic student/teacher/attendance fixtures. The security-policy script was corrected to tolerate legacy helper functions that are absent from a clean 001–035 install and to assert the actual `pg_catalog, auth` search path. It has now been added to the combined disposable workflow; its result is pending in run [48639294449](https://github.com/tamimhasansiyam-coder/moulvibazar-philosophy-portal/actions/runs/48639294449).
- PR #55 is one commit behind current `main` because `main` now includes the reproducible `package-lock.json` and `npm ci` workflow updates. Bring the branch up to date before final merge review.
- PR #55 and PR #57 remain Draft/open. No PR was merged and no Production migration, policy, account, or application data was changed.

### Reconciliation decision

The Production ledger still contains only five timestamped migrations, while the live schema contains legacy and partial objects not represented by that ledger. The live attendance policy-name mismatch above demonstrates why migration replay cannot be inferred from the repository's clean-install success. The Production migration ledger remains **unreconciled**. A schema-only snapshot and object-by-object baseline mapping are still required before any Production migration plan can be approved.

