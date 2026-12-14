// STEP 4 - Prove the migration: compare row counts with the backup, and optionally test a real login.
// Run: NEW_URL=... NEW_SERVICE_KEY=... NEW_ANON_KEY=... BACKUP_DIR=backups/<stamp> \
//      [TEST_EMAIL=... TEST_PASSWORD=...] node migration/04_verify.mjs
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
const need = (k) => { if (!process.env[k]) { console.error(`Missing ${k}`); process.exit(1); } return process.env[k]; };
const svc = createClient(need('NEW_URL'), need('NEW_SERVICE_KEY'), { auth: { persistSession: false } });
const anon = createClient(process.env.NEW_URL, need('NEW_ANON_KEY'), { auth: { persistSession: false } });
const counts = readFileSync(`${need('BACKUP_DIR')}/counts.tsv`, 'utf8').trim().split('\n').map((l) => l.split('\t'));
let bad = 0;
const report = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) bad++; };

for (const [name, expected] of counts) {
  const exp = Number(expected);
  if (name === 'auth.users') {
    let n = 0; for (let p = 1; ; p++) { const { data } = await svc.auth.admin.listUsers({ page: p, perPage: 1000 }); n += data.users.length; if (data.users.length < 1000) break; }
    report(n === exp, `auth.users: old ${exp} / new ${n}`);
  } else if (name.startsWith('public.')) {
    const { count, error } = await svc.from(name.slice(7)).select('*', { count: 'exact', head: true });
    report(!error && count === exp, `${name}: old ${exp} / new ${error ? error.message : count}`);
  } else if (name.startsWith('storage:')) {
    const bucket = name.slice(8); let n = 0;
    const walk = async (prefix) => { for (let o = 0; ; o += 100) { const { data } = await svc.storage.from(bucket).list(prefix, { limit: 100, offset: o });
      if (!data?.length) break; for (const e of data) e.id === null ? await walk(prefix ? `${prefix}/${e.name}` : e.name) : n++; if (data.length < 100) break; } };
    await walk('');
    report(n === exp, `storage ${bucket}: old ${exp} files / new ${n}`);
  }
}
// existing roles survived?
const { data: roles } = await svc.from('user_roles').select('role');
console.log('roles in new project:', JSON.stringify(roles.reduce((a, r) => ((a[r.role] = (a[r.role] || 0) + 1), a), {})));

if (process.env.TEST_EMAIL) {
  const { data, error } = await anon.auth.signInWithPassword({ email: process.env.TEST_EMAIL, password: need('TEST_PASSWORD') });
  report(!error, `existing user can log in with OLD password: ${process.env.TEST_EMAIL}${error ? ' - ' + error.message : ''}`);
  if (!error) {
    const { data: prof } = await anon.from('profiles').select('full_name, student_id').eq('user_id', data.user.id).maybeSingle();
    report(!!prof, `RLS lets the user read their own profile (${prof?.full_name ?? 'none'})`);
    const { count } = await anon.from('profiles').select('*', { count: 'exact', head: true });
    report(count <= 1 || (await anon.from('user_roles').select('role').eq('user_id', data.user.id)).data?.some((r) => r.role === 'admin'),
           `RLS: a normal user sees only own profile (sees ${count})`);
  }
}
console.log(bad ? `\n${bad} check(s) FAILED - do NOT switch over or touch the old backend.` : '\nAll checks passed. Safe to point the frontend at the new project (keep the old one untouched for now).');
process.exit(bad ? 1 : 0);
