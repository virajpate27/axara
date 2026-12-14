#!/usr/bin/env bash
# STEP 1 - Back up the ORIGINAL backend. Read-only: nothing is changed or deleted at the source.
# Needs: pg_dump/psql (PostgreSQL client 15+), and OLD_DB_URL = the original project's Postgres connection string.
set -euo pipefail
: "${OLD_DB_URL:?Set OLD_DB_URL, e.g. export OLD_DB_URL='postgresql://postgres:PASSWORD@db.xxxx.supabase.co:5432/postgres'}"
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="${BACKUP_DIR:-backups/$STAMP}"
mkdir -p "$OUT"
echo ">> Backing up to $OUT"

# 1. Full structure of public schema (reference + disaster recovery)
pg_dump "$OLD_DB_URL" --schema-only --schema=public --no-owner --no-privileges -f "$OUT/public_schema.sql"

# 2. All application data (profiles, courses, enrollments, exams, inquiries, announcements, reviews, gallery, results, chats...)
pg_dump "$OLD_DB_URL" --data-only --schema=public --no-owner --no-privileges -f "$OUT/public_data.sql"

# 3. Login accounts INCLUDING password hashes (bcrypt) so users keep their passwords
pg_dump "$OLD_DB_URL" --data-only --no-owner --no-privileges --column-inserts \
        --table=auth.users --table=auth.identities -f "$OUT/auth_data.sql"

# 4. Row counts, used later to prove nothing was lost
: > "$OUT/counts.tsv"
printf 'auth.users\t%s\nauth.identities\t%s\n' \
  "$(psql "$OLD_DB_URL" -Atc 'select count(*) from auth.users')" \
  "$(psql "$OLD_DB_URL" -Atc 'select count(*) from auth.identities')" >> "$OUT/counts.tsv"
for t in $(psql "$OLD_DB_URL" -Atc "select tablename from pg_tables where schemaname='public' order by 1"); do
  printf 'public.%s\t%s\n' "$t" "$(psql "$OLD_DB_URL" -Atc "select count(*) from public.\"$t\"")" >> "$OUT/counts.tsv"
done
psql "$OLD_DB_URL" -Atc "select id, public, file_size_limit from storage.buckets order by 1" > "$OUT/buckets.txt" || true
psql "$OLD_DB_URL" -Atc "select bucket_id, count(*) from storage.objects group by 1 order by 1" | tr '|' '\t' | sed 's/^/storage:/' >> "$OUT/counts.tsv" || true

( cd "$OUT" && shasum -a 256 *.sql > SHA256SUMS )
echo ">> Done. Files:"; ls -la "$OUT"; echo; cat "$OUT/counts.tsv"
echo ">> Copy $OUT somewhere safe (second disk / cloud drive) BEFORE continuing."
echo ">> Storage FILES are separate: run  BACKUP_ONLY=1 OLD_URL=... OLD_SERVICE_KEY=... node migration/03_migrate_storage.mjs"
