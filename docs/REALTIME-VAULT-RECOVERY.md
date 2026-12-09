# Realtime and Vault Recovery Plan

## Scope and safety
This plan separates database-resident metadata from Supabase-managed service configuration. The companion GitHub Actions workflow performs a read-only PostgreSQL audit. It does not modify production, query decrypted Vault values, or change Realtime publications.

## Realtime
- The encrypted PostgreSQL backup captures database objects included by `pg_dump`; the existing isolated restore test checks that the `realtime` schema is present in the archive, but that is not a full hosted Realtime service restore.
- Audit `pg_publication` and `pg_publication_tables` to record publication flags and table membership.
- Record the Realtime extension version and relevant migration/configuration state.
- After a disaster, restore the database snapshot first, then compare/recreate publication membership using reviewed SQL and verify Realtime through the Supabase project/API. Do not assume restoring the schema starts the hosted Realtime service or restores project-level settings.
- Do not enable tables automatically: publication changes can expose row changes to subscribed clients and must be checked against RLS and data sensitivity.

## Vault
- The audit records only whether the Vault extension/schema exist and the number of rows in `vault.secrets`. It intentionally does not query secret names, plaintext, decrypted views, or key material.
- The PostgreSQL dump may contain Vault database objects and encrypted secret payloads. This alone does not establish that the Supabase-managed encryption key required to decrypt them is recoverable from the dump.
- Maintain an external inventory of the *purpose* and owning system for each required secret, without copying secret values into Git or reports. Keep recoverable source credentials in their original provider or a separately controlled password manager/secret manager.
- For recovery, restore database state only in an isolated environment first. Confirm the current Supabase-supported Vault key recovery/migration procedure with Supabase before relying on restored encrypted values. If the key cannot be exported/recovered, re-enter or rotate required secrets from their authoritative source and validate dependent integrations.
- Never print `vault.decrypted_secrets`, secret values, encryption keys, service-role keys, or database passwords in Actions logs or artifacts.

## Operational controls
1. Keep `SUPABASE_DB_PASSWORD` and `BACKUP_ENCRYPTION_KEY` in GitHub Actions secrets; preserve the encryption key separately from GitHub.
2. Keep encrypted database and Storage artifacts; note their retention limits (90 days for the current backups).
3. Run the metadata audit after important Realtime/Vault changes and before a planned recovery exercise.
4. Perform a controlled restore drill in an isolated environment. Never point a restore test at production.
5. Treat weekly snapshots as point-in-time backups, not real-time replication. Define an acceptable recovery point objective (RPO) separately.

## Current known limitations
- The existing database restore drill restores Auth and public schemas into disposable PostgreSQL. It does not validate a full Supabase platform restore.
- The Storage restore drill validates decryption, safe extraction, manifest, and object integrity in a temporary workspace; it does not restore to a live Storage service.
- Hosted Realtime runtime/configuration and Vault encryption-key recoverability remain separate dependencies requiring platform-specific verification.
