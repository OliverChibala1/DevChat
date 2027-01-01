> **Historical Cloudflare setup** — See [Vercel operations](VERCEL.md) for the active deployment. The previous address forwards to the Vercel app.

# Upgrade an existing DevChat D1 database

Use these instructions only for a separately hosted Worker with its own D1 binding. No remote command is part of the local development or test scripts. Keep the existing database UUID, migrations_dir, Worker name, domain and auth pepper. Never replay historical SQL directly on a populated database. A local source archive does not back up Cloudflare.

1. Confirm the correct Cloudflare account, Worker and database binding in the dashboard. Check used space, available capacity, pending migrations and the current deployed Worker version. Record its version and a rollback checkpoint. Keep the prior source and secrets safe. Test on isolated staging first.
2. Review the migration ledger. The previous release includes 0006_free_media.sql. The current schema includes 0007_workspace.sql, 0008_preferences.sql, 0009_email_login.sql and 0010_private_contacts.sql. If the ledger disagrees with the actual schema, stop and reconcile it on a copy. Do not delete historical files, drop tables, mark a migration applied by guesswork or run another d1 create.
3. Pause production writes for the backup and cutover window if needed. The following commands use the existing devchat binding name. Execute them only when ready to access production.

```bash
npx --yes wrangler@4 whoami
npx --yes wrangler@4 d1 migrations list devchat --remote
bash scripts/backup-db.sh
```

The helper makes a dated SQL export in backups with restrictive permissions. Check the file, encrypt it, store it away from Git and rehearse a restore into an **empty isolated database**. D1 media payloads are part of this export. Any separately configured R2 objects require a separate backup. Compare counts and sample authorized reads in staging. Do not print secrets, message contents or verifier rows in logs.

4. Review the SQL. 0007 extends profiles, receipts, groups, memberships and both message tables, and adds connections, invitations, activity, settings, flags, changes and updates. Existing snippets default to plain text. Existing groups become projects. Ownership continues to come from dev_groups.owner. New directory listings default off. 0008 adds profile preferences, image references and indexes. 0009 indexes normalized email addresses, blocks new duplicates and preserves existing accounts. Shared addresses require previous username sign-in until users set distinct addresses. Legacy accounts still require verified email for email recovery. No existing messages, credentials or migration files are intentionally removed.
5. Only after staging, backup validation and approval, apply pending migrations before loading the new Worker.

```bash
npx --yes wrangler@4 d1 migrations apply devchat --remote
npx --yes wrangler@4 d1 migrations list devchat --remote
```

Stop on errors. Verify table and index presence, retained row counts and the ability to sign in with pre-upgrade test credentials. Follow DEPLOYMENT.md for the standalone release.

## Rollback

Stop rollout and pause writes if integrity is in question. Revert the Worker to the recorded known-good version using the Cloudflare dashboard. Retain the additive columns and tables. Older clients may show new card types as ordinary text. Do not remove columns or run old CREATE statements. Verify account access, group visibility and media with the restored Worker. Check installed PWAs for cached clients. If data repair is necessary, preserve a fresh export first, rehearse the pre-change recovery on an isolated copy, review writes since backup and get explicit approval for any live restoration. A full restore can lose newer messages. Reconcile new writes before resuming traffic.
