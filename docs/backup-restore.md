# Database Backup and Restore Guide

This guide covers taking manual PostgreSQL backups from Neon (or any hosted PostgreSQL instance) without ever printing or committing credentials, and restoring a backup safely into a local test database.

## 1. Remote Backup (`npm run backup:remote`)

Prerequisites:
- PostgreSQL client tools (`pg_dump` and `psql`) installed locally and available on `PATH`.
- `backups/` is git-ignored in `.gitignore` — never commit backup files.

Run:

```bash
npm run backup:remote
```

Behavior:
1. Prompts for the PostgreSQL connection string with **hidden (no-echo) input**.
2. Requires `sslmode=require` and strips `channel_binding=require` if present.
3. Runs `pg_dump --no-owner --no-acl --clean --if-exists` into `backups/ats-backup-<YYYYMMDD-HHMMSSZ>.sql`.
4. Never writes the connection string to disk or logs.

## 2. Neon Automated Backups

In addition to manual `pg_dump` snapshots, check your Neon project's **Backups / Branches** settings before going live ([docs/going-live-checklist.md](going-live-checklist.md)):
- Free Neon tiers have limited branch history / point-in-time restore windows.
- Paid plans extend PITR retention for production candidate data and uploaded `stored_files`.

## 3. Restore Procedure (Local Test Database Only)

Always test a restore against your **local test database** (`ats_test`), never against production:

```bash
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f backups/ats-backup-<timestamp>.sql
```

Then verify schema and data integrity:

```bash
npm run check:integrity
```

For `UPLOAD_DRIVER=database`, `stored_files` bytes live inside PostgreSQL and are included automatically in `pg_dump` and `psql` restores.
