# Harmony Hub (Axara Music Academy)

React + TypeScript + Vite frontend, Supabase backend (PostgreSQL, Auth, Storage, Edge Functions).

## 1. Run it locally

```bash
npm install
cp .env.example .env        # then fill in YOUR Supabase project URL + anon (publishable) key
npm run dev                 # http://localhost:8080
```

Production build: `npm run build` (static files in `dist/`, host anywhere: Netlify, Vercel, Nginx, S3...).
Single-page app: configure the host to serve `index.html` for unknown paths.

## 2. Set up your own Supabase backend

1. Create a project at supabase.com (or self-host Supabase).
2. `npm i -g supabase` (or use `npx supabase`), then:
   ```bash
   supabase login
   supabase link --project-ref <your-ref>
   supabase db push                     # creates every table, RLS policy, bucket and function
   cp supabase/functions.env.example supabase/functions.env   # fill in RESEND_API_KEY, AI_API_KEY
   supabase secrets set --env-file supabase/functions.env
   supabase functions deploy music-chat send-signup-otp send-inquiry-reply send-announcement-email dev-admin
   ```
3. In Auth settings, add your site URL (and `http://localhost:8080`) to the allowed redirect URLs.
4. Email: verify a domain with Resend, then set the "From" address in **Developer Panel > System > Email**.

Secrets (`RESEND_API_KEY`, `AI_API_KEY`, the service-role key) only ever live in Supabase function secrets.
Never put them in `.env` / frontend code. `.env` only holds the public URL and anon key.

## 3. Migrate existing data from the old backend  (`migration/`)

Read-only on the old backend; nothing is deleted. Needs the PostgreSQL client tools (`pg_dump`, `psql` 15+).

```bash
# 1. back up the OLD project (database, accounts + password hashes, row counts)
export OLD_DB_URL='postgresql://postgres:<password>@<old-host>:5432/postgres'
migration/01_backup.sh                        # -> backups/<timestamp>/

# 1b. back up the uploaded FILES to disk too
BACKUP_ONLY=1 OLD_URL=<old-url> OLD_SERVICE_KEY=<old-service-key> node migration/03_migrate_storage.mjs

# 2. load into the NEW project (after `supabase db push`)
export NEW_DB_URL='postgresql://postgres:<password>@db.<new-ref>.supabase.co:5432/postgres'
BACKUP_DIR=backups/<timestamp> migration/02_restore.sh

# 3. copy files old -> new (same paths, checksum-verified)
OLD_URL=... OLD_SERVICE_KEY=... NEW_URL=... NEW_SERVICE_KEY=... node migration/03_migrate_storage.mjs

# 4. prove it
NEW_URL=... NEW_SERVICE_KEY=... NEW_ANON_KEY=... BACKUP_DIR=backups/<timestamp> \
TEST_EMAIL=<a real student> TEST_PASSWORD=<their password> node migration/04_verify.mjs
```

Only after step 4 passes, point `.env` at the new project. Keep the old project untouched until you are satisfied.

**If you cannot get a database connection string / service key for the old project**, passwords cannot be
copied (they exist only as hashes inside the old auth system). Safe fallback: export each table as CSV
from the old backend, import into the new project, re-create users, and have everyone use "Forgot password"
once. Student IDs, enrollments, exam records etc. are preserved because they are keyed by user id, so keep
the original user ids when re-creating accounts.

## 4. Your first developer account

Sign up normally in the app, then run once in the Supabase SQL editor:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'developer' FROM auth.users WHERE email = 'you@example.com';
```

(this also gives the account the admin role). A **Developer** button then appears in the navigation, opening `/developer`.
After that, developers manage other developers/admins from **Developer Panel > Users**.

## 5. Developer Control Panel

| Tab | What it controls (all stored in the database, live on the site) |
|---|---|
| Dashboard | student / course / enrollment counts, recent registrations, DB + storage size, integration errors |
| Website | name, logo, favicon, title, description, colours, light/dark default, footer, page visibility |
| Users | roles (student/admin/developer), suspend / deactivate / reactivate, login history |
| Courses | create/edit/publish/delete, category, enrollment open/closed |
| Content | home-page text, contact info, FAQs, announcements, reviews, gallery |
| System | maintenance mode, chatbot, email, upload limits & types, idle timeout, secret status |
| Security | append-only audit log, login history, system events |

Security model: developer rights are enforced by PostgreSQL (RLS policies, triggers, `is_developer()` checks
inside every `dev_*` function), not by hidden buttons. Admins and students cannot grant themselves the
developer role, read private settings or the audit log, or change upload limits. The last developer
cannot be removed. Secret keys are never sent to the browser.

## 6. Tests

`supabase/tests/` contains the SQL security test-suite (privilege escalation, settings, audit log,
enrollment control). Run it against a scratch database after `supabase db push`.
