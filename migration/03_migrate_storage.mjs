// STEP 3 - Copy every file from the OLD project's storage buckets to the NEW project, keeping identical paths
// (database rows store these paths/URLs, so paths must not change). Read-only on the old project.
// Backup files only:  BACKUP_ONLY=1 OLD_URL=... OLD_SERVICE_KEY=... node migration/03_migrate_storage.mjs
// Run:  OLD_URL=... OLD_SERVICE_KEY=... NEW_URL=... NEW_SERVICE_KEY=... node migration/03_migrate_storage.mjs
// Service keys are secrets: use them only in your terminal, never in .env files that get committed or in frontend code.
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const need = (k) => { if (!process.env[k]) { console.error(`Missing ${k}`); process.exit(1); } return process.env[k]; };
const oldC = createClient(need('OLD_URL'), need('OLD_SERVICE_KEY'), { auth: { persistSession: false } });
// BACKUP_ONLY=1 -> just download every file to LOCAL_BACKUP_DIR (no new project needed yet).
const BACKUP_ONLY = process.env.BACKUP_ONLY === '1';
const LOCAL = process.env.LOCAL_BACKUP_DIR || (BACKUP_ONLY ? 'backups/storage' : '');
const newC = BACKUP_ONLY ? null : createClient(need('NEW_URL'), need('NEW_SERVICE_KEY'), { auth: { persistSession: false } });
const BUCKETS = (process.env.BUCKETS || 'exam-documents,results,gallery').split(',');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

async function listAll(client, bucket, prefix = '') {
  const files = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await client.storage.from(bucket).list(prefix, { limit: 100, offset });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    if (!data.length) break;
    for (const e of data) {
      const p = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id === null) files.push(...await listAll(client, bucket, p));      // folder
      else files.push({ path: p, mime: e.metadata?.mimetype, size: e.metadata?.size });
    }
    if (data.length < 100) break;
  }
  return files;
}

const manifest = { startedAt: new Date().toISOString(), buckets: {} };
let failed = 0;
for (const bucket of BUCKETS) {
  const files = await listAll(oldC, bucket);
  console.log(`\n[${bucket}] ${files.length} files in old project`);
  manifest.buckets[bucket] = { old: files.length, copied: 0, failed: [] };
  for (const f of files) {
    try {
      const { data: blob, error: dErr } = await oldC.storage.from(bucket).download(f.path);
      if (dErr) throw dErr;
      const buf = Buffer.from(await blob.arrayBuffer());
      if (LOCAL) { const fp = join(LOCAL, bucket, f.path); mkdirSync(dirname(fp), { recursive: true }); writeFileSync(fp, buf); }
      if (BACKUP_ONLY) { manifest.buckets[bucket].copied++; process.stdout.write('.'); continue; }
      const { error: uErr } = await newC.storage.from(bucket).upload(f.path, buf, { contentType: f.mime, upsert: true });
      if (uErr) throw uErr;
      // verify what landed is byte-identical
      const { data: back, error: vErr } = await newC.storage.from(bucket).download(f.path);
      if (vErr) throw vErr;
      if (sha(Buffer.from(await back.arrayBuffer())) !== sha(buf)) throw new Error('checksum mismatch after upload');
      manifest.buckets[bucket].copied++;
      process.stdout.write('.');
    } catch (e) {
      failed++; manifest.buckets[bucket].failed.push({ path: f.path, error: String(e.message || e) });
      process.stdout.write('x');
    }
  }
  console.log(`\n[${bucket}] copied ${manifest.buckets[bucket].copied}/${files.length}`);
}
manifest.finishedAt = new Date().toISOString();
writeFileSync('storage-manifest.json', JSON.stringify(manifest, null, 2));
console.log(failed ? `\n${failed} file(s) FAILED - see storage-manifest.json` : '\nAll files copied and checksum-verified. Manifest: storage-manifest.json');
process.exit(failed ? 1 : 0);
