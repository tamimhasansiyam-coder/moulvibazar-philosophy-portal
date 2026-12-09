# Single Developer Super Admin binding

The portal has exactly one Super Admin: the already-existing, user-confirmed Developer account. Do not create a second account or promote another profile.

## Migration 015

After the production read-only preflight confirms the Auth/profile schema and migrations 007–014 have been reconciled, apply `supabase/migrations/015_single_developer_super_admin.sql`.

The migration:
- Requires exactly one active `super_admin` profile and binds its existing Auth/profile UUID in the private `super_admin_bootstrap_state` table.
- Stops with an error if the profile count or any previously completed binding does not match. It never guesses between accounts.
- Makes the completed binding immutable and revokes direct bootstrap-table access from `service_role` as well as browser roles.
- Enforces the single-Super-Admin rule even on writes made with a service-role JWT.
- Adds a unique database index so a second Super Admin row cannot be created.
- Restricts the Developer identity, role and active status against authenticated-client changes.
- Rejects attempts to assign the Super Admin role to any other profile.
- Restricts the Super Admin profile from anonymous and other authenticated SELECT paths.
- Exposes only a boolean `is_designated_developer()` RPC to authenticated sessions; the UUID remains private.
- Marks any linked or email-matched teacher-directory row as private/inactive and hides historical teacher-application rows from Department Admins.

## Verification

Run `supabase/diagnostics/super-admin-invariant-verification.sql` after migration 015. Expected results:
- `developer_binding_completed = true`
- `developer_uid_bound = true`
- `exactly_one_active_super_admin = true`
- `bound_account_matches_super_admin = true`
- `profiles_single_super_admin_idx` and `super_admin_bootstrap_state_immutable` exist
- `service_role_can_select_bootstrap = false` and `service_role_can_update_bootstrap = false`
- `is_designated_developer` is executable by authenticated users only

The app checks the boolean RPC before accepting a profile whose database role is `super_admin`. If the RPC is missing or returns anything other than true, Developer sign-in fails closed.

**Important:** The migration is a production database change. Do not apply it until the read-only preflight and migrations 007–014 compatibility review are complete. Never expose the bootstrap table or database credentials to the browser.

## Manual production application workflow

After this PR is merged and the latest preflight still confirms exactly one active Super Admin, run the GitHub Actions workflow **Apply single Developer Super Admin migration** from the `main` branch.

The workflow requires the exact confirmation phrase `APPLY-015`. It runs migration 015 in a single PostgreSQL transaction, then runs the invariant verification and rollback-only regression checks. If a migration statement fails, the migration transaction is rolled back. The verification and regression tests run after the migration has committed; if a post-check fails, do not rerun the migration blindly—inspect the report and correct the failed check.

Workflow URL:
`https://github.com/tamimhasansiyam-coder/moulvibazar-philosophy-portal/actions/workflows/apply-super-admin-migration-015.yml`
