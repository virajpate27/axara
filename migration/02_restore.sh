#!/usr/bin/env bash
# STEP 2 - Load a backup into YOUR new Supabase project.
# Prerequisite: the new project already has the schema: `supabase link --project-ref <ref> && supabase db push`
set -euo pipefail
: "${NEW_DB_URL:?Set NEW_DB_URL to the NEW project Postgres connection string}"
: "${BACKUP_DIR:?Set BACKUP_DIR to the folder created by 01_backup.sh}"
BACKUP_DIR=$(cd "$BACKUP_DIR" && pwd)
( cd "$BACKUP_DIR" && shasum -a 256 -c SHA256SUMS )   # backup not corrupted?

# Safety: refuse to run into a project that already has users, unless forced.
EXISTING=$(psql "$NEW_DB_URL" -Atc "select count(*) from auth.users")
if [ "$EXISTING" != "0" ] && [ "${FORCE:-0}" != "1" ]; then
  echo "!! New project already has $EXISTING users. Aborting. (Re-run with FORCE=1 only if you are sure.)"; exit 1
fi
psql "$NEW_DB_URL" -Atc "select 1 from information_schema.tables where table_schema='public' and table_name='site_settings'" | grep -q 1 \
  || { echo "!! Schema missing. Run 'supabase db push' first."; exit 1; }

WRAP=$(mktemp)
cat > "$WRAP" <<SQL
\set ON_ERROR_STOP on
BEGIN;
-- Load rows exactly as they were: don't fire triggers (they would regenerate student ids / inquiry
-- reference numbers / updated_at, or add duplicate roles).
SET session_replication_role = replica;
-- The first migration seeds 8 sample courses; remove them so the real courses replace them.
DELETE FROM public.courses;
\i $BACKUP_DIR/auth_data.sql
\i $BACKUP_DIR/public_data.sql
COMMIT;
SQL
psql "$NEW_DB_URL" -f "$WRAP"
rm -f "$WRAP"
echo ">> Data restored. Next: node migration/03_migrate_storage.mjs  then  node migration/04_verify.mjs"
