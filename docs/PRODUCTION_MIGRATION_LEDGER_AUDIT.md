# Production migration ledger audit

Audit date: 2026-12-10

## Verified facts

- The repository contains migrations 001, 002, and 004 through 029. There is no checked-in 003 migration on main.
- The Supabase migration ledger currently contains five timestamped entries: `20261210060207` (managed_course_catalog_024), `20261210060215` (academic_session_management_025), `20261210060224` (normalized_course_offerings_026), `20261210060232` (attendance_course_offerings_027), and `20261210070738` (grant_admin_update_site_public_info, migration 028).
- Migration 029's split academic-session policies are present in the live database and were previously verified by a read-only policy query and an anon-role test, but migration 029 does not appear in the Supabase migration listing.
- Migrations 001–023 also do not appear in the migration listing, even though their SQL files exist in the repository and the corresponding live schema objects are present.
- PR #4 is now closed and unmerged. Its proposed migration `003_auth_security_baseline.sql` checks for a `notice_comments` SELECT policy named `Authenticated users can read comments on accessible notices`; that exact policy name was not present in the live policy inventory during this audit. Do not reopen or merge that migration without a fresh schema comparison.

## Attendance report correctness

The report RPC previously returned 0% when a student had no recorded classes, and the UI treated that as an actual attendance failure. The candidate migration now returns NULL for the no-class case, and the report UI displays a neutral “ক্লাসের তথ্য নেই” state. This preserves the distinction between missing attendance data and a genuine 0% attendance result.

## Attendance policy configuration check

The current Production `attendance_settings` row is configured with a 100% minimum attendance threshold and a 0.00 late-credit weight. This may be intentional test configuration; it was not changed. The README was corrected not to claim a fixed 75% default or a universal National University requirement. The Department Admin should confirm the institution's approved threshold and late-credit policy before real attendance records are entered.

## Demo seed data

The previous `supabase/seed.sql` contained sample courses, old semester labels, a hard-coded 75% attendance threshold, placeholder contact details, and demo notices/routines. It could conflict with the requirement that teachers and Department Admins manage real academic data manually. The default seed file is now intentionally empty; no Production rows were changed. Historical migration 017 also contains legacy course seed statements and must not be replayed as part of a blind migration push.

## Capacity verification boundary

The current Production fixture has six profiles: one Department Admin, one Teacher, one designated Developer, and three Students. The candidate code adds server-side filtering, 50-row student-management pages, 500-row attendance/report batches, and bounded attendance-session loading. This is an architectural improvement for the expected 600–700 students, but no synthetic 700-student dataset or concurrent-user load test was run against Production. Do not present the portal as having passed a 700-user capacity test. A separate isolated load test should be performed before a large-scale rollout.

A separate remaining scale item is class chat: the current repository loads all chat sessions/directives and all messages for the selected session in one request. That is acceptable for a small initial dataset but may hit the PostgREST row cap or increase load as message history grows. Cursor-based message pagination and an older-message loading UI should be completed before high-volume class chat use.

## Current Developer identity invariant

A read-only Production check on 2026-12-10 confirmed that the Developer bootstrap binding is complete, exactly one active Super Admin exists, and that account matches the immutable bootstrap binding. The existing Teacher Directory and Teacher Application privacy policies are confirmed as RESTRICTIVE. The repository's rollback-only `single_developer_super_admin.sql` regression script also completed without an SQL error. No Developer identifier is recorded in this report.

## Backup workflow audit

- The database backup workflow completed successfully on 2026-12-09. It created an encrypted PostgreSQL custom-format artifact (83,479 bytes) with 90-day retention, and the pg_restore --list step verified that the archive is readable.
- The Storage backup workflow completed successfully, but both its run log and the current storage.buckets query report zero buckets. This is consistent with the current project state; there are no Storage object files in this project to back up at present.
- The backup-restore workflow exists and restores Auth/public schemas into an isolated PostgreSQL container. Its first recorded run (2026-12-09) failed because the isolated database did not have the `auth` schema when `pg_restore` began. A later commit added `CREATE SCHEMA IF NOT EXISTS auth` before restore, but the workflow has not yet been rerun after that correction. The archive-list check is verified; full database restore readiness is therefore not yet claimed.
- The database dump does not include Storage object bytes; the separate Storage workflow handles those. Keep that distinction when planning recovery.
- The database backup schedule is weekly, so the recovery point objective can be up to seven days. This is a reasonable low-cost baseline for an empty/test portal, but it should be reviewed before daily real attendance and academic records are entered.
- The GPG backup passphrase is essential to recover either artifact. Keep a secure offline copy in a password manager or equivalent; GitHub Actions Secret alone is not a recovery plan if repository access is lost. Never commit the key to the repository.

## Remaining Supabase advisories

The current Production advisor snapshot reported no critical findings. It did report:

- Leaked-password protection is disabled in Supabase Auth. This setting was not changed during the audit; it needs a separate Auth configuration/plan review because it can affect password registration and reset behavior.
- Sixteen foreign keys are currently reported without covering indexes. The candidate migration adds the attendance_sessions(course_id) index because the attendance report filters on that column. The remaining candidates were not indexed blindly: their actual query frequency and table size should justify the extra storage and write cost.
- Five indexes are currently reported as unused. They were not dropped because this database has very little real workload, so usage statistics are not representative.
- Security-definer execution warnings exist for functions that are intentionally exposed to authenticated users and enforce role checks internally. The candidate migration revokes API execution from trigger-only functions and removes anon execution from role helpers; its transactional privilege check leaves only get_public_portal_stats() executable by anon.
- The current Production snapshot reports 26 RLS init-plan warnings and 13 overlapping permissive-policy groups. A transactional dry-run of migrations 030–034 reduced both checks to zero without changing Production.
- One mutable search_path warning for guard_chat_message_update is addressed by migration 033.

These are advisor findings, not all confirmed vulnerabilities. In particular, an unused index or authenticated SECURITY DEFINER RPC is not automatically unsafe; each must be assessed against its actual workload and authorization logic.

## Deployment blocker

The local migration directory and the remote migration ledger are not reconciled. Do not run a blind supabase db push, replay migrations 001–029, or apply candidate migrations 030–034 to Production until the live schema and migration ledger have been reconciled.

A migration file existing in GitHub does not prove it was applied to Production. Likewise, an object existing in Production does not prove the migration that created it is registered in the remote migration ledger.

## Safe reconciliation sequence

1. Create or use a separate Supabase staging branch/project and confirm its cost before creating it.
2. Capture a schema-only snapshot of the current Production database. Do not copy Production student/account data into staging unless separately authorized and protected.
3. Compare every live table, column, constraint, index, function, trigger, grant, and RLS policy against migrations 001–029.
4. Identify which migrations were actually applied manually, which were applied by the Supabase migration system, and which are obsolete or superseded. Do not mark a migration applied based only on its filename.
5. Establish a verified baseline for the existing live schema, then test migrations 030–034 in order against that baseline.
6. Run the role-matrix tests and attendance/report RPC tests in staging. Verify public, student, teacher, department administrator, and designated Developer access separately.
7. Only after staging passes, request explicit approval before applying any new migration to Production.

## Candidate migrations in PR #55

- 030_profiles_select_privacy_hardening.sql
- 031_student_management_permissions_and_pagination.sql
- 032_attendance_server_side_summaries.sql
- 033_security_and_rls_policy_optimization.sql
- 034_preserve_student_attendance_history.sql

These are draft code changes only. None has been applied to Production.
