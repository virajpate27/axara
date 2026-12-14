import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, XCircle } from 'lucide-react';
import { sb } from '@/integrations/supabase/dev';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Section, Confirm, useAllSettings, errMsg } from './common';

const MIME_CHOICES = [
  ['image/jpeg', 'JPEG'], ['image/png', 'PNG'], ['image/webp', 'WebP'], ['image/gif', 'GIF'], ['application/pdf', 'PDF'],
];
const BUCKETS = [
  { id: 'exam-documents', label: 'Exam documents (students, private)' },
  { id: 'results', label: 'Result files (private)' },
  { id: 'gallery', label: 'Gallery & branding images (public)' },
];

const SystemTab = () => {
  const { values, loading, save } = useAllSettings();
  const [f, setF] = useState<Record<string, any>>({});
  const [confirmMaint, setConfirmMaint] = useState(false);
  const [limits, setLimits] = useState<Record<string, { mb: number; mimes: string[] }>>({});
  const [integrations, setIntegrations] = useState<any>(null);
  useEffect(() => { if (!loading) setF(values); }, [loading, values]);
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));

  const loadLimits = async () => {
    const { data, error } = await sb.rpc('dev_get_bucket_limits');
    if (error) { toast.error(`Could not load upload limits: ${error.message}`); return; }
    const m: any = {};
    (data ?? []).forEach((b: any) => { m[b.bucket] = { mb: Math.round(((b.max_bytes ?? 0) / 1048576) * 10) / 10, mimes: b.allowed_mime_types ?? [] }; });
    setLimits(m);
  };
  const loadIntegrations = async () => {
    const { data, error } = await supabase.functions.invoke('dev-admin', { body: { action: 'integration_status' } });
    if (error) setIntegrations({ error: errMsg(error) }); else setIntegrations(data);
  };
  useEffect(() => { loadLimits(); loadIntegrations(); }, []);

  const saveBucket = async (id: string) => {
    const l = limits[id];
    const { error } = await sb.rpc('dev_set_bucket_limits', { p_bucket: id, p_max_bytes: Math.round(l.mb * 1048576), p_mimes: l.mimes });
    if (error) { toast.error(`Failed: ${error.message}`); return; }
    if (id === 'exam-documents') await save({ 'uploads.exam_max_mb': l.mb }, `Upload limits saved for ${id}`);   // keeps the upload form in step
    else toast.success(`Upload limits saved for ${id}`);
    loadLimits();
  };

  const maintenanceOn = f['maintenance.enabled'] === true;

  return (
    <div className="space-y-6">
      <Section title="Maintenance mode" description="Visitors and students see a maintenance page. Admins/developers can still sign in and use the site.">
        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div className="flex items-center gap-2"><Label>Maintenance mode</Label>{maintenanceOn && <Badge variant="destructive">ON</Badge>}</div>
          <Switch checked={maintenanceOn} onCheckedChange={(v) => (v ? setConfirmMaint(true) : save({ 'maintenance.enabled': false }, 'Maintenance mode turned off'))} />
        </div>
        <div className="space-y-2"><Label>Message shown to visitors</Label>
          <Textarea rows={2} maxLength={300} value={f['maintenance.message'] ?? ''} onChange={(e) => set('maintenance.message', e.target.value)} /></div>
        <Button variant="outline" onClick={() => save({ 'maintenance.message': f['maintenance.message'] ?? '' }, 'Message saved')}>Save message</Button>
        <Confirm open={confirmMaint} onOpenChange={setConfirmMaint} title="Turn on maintenance mode?" destructive confirmLabel="Turn on"
          description="Students and visitors will immediately be blocked from the website until you turn this off again."
          onConfirm={async () => { await save({ 'maintenance.enabled': true }, 'Maintenance mode is ON'); }} />
      </Section>

      <Section title="Chatbot" description="The music assistant on every page.">
        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <Label>Chatbot enabled</Label>
          <Switch checked={f['chatbot.enabled'] !== false} onCheckedChange={(v) => save({ 'chatbot.enabled': v }, v ? 'Chatbot enabled' : 'Chatbot disabled')} />
        </div>
        <div className="space-y-2"><Label>Extra instructions (added to the chatbot's built-in prompt, e.g. current offers)</Label>
          <Textarea rows={4} maxLength={2000} value={f['chatbot.extra_instructions'] ?? ''} onChange={(e) => set('chatbot.extra_instructions', e.target.value)} /></div>
        <div className="space-y-2"><Label>Model override (blank = server default)</Label>
          <Input maxLength={100} value={f['chatbot.model'] ?? ''} onChange={(e) => set('chatbot.model', e.target.value)} /></div>
        <Button onClick={() => save({ 'chatbot.extra_instructions': f['chatbot.extra_instructions'] ?? '', 'chatbot.model': f['chatbot.model'] ?? '' }, 'Chatbot settings saved')}>Save chatbot settings</Button>
      </Section>

      <Section title="Email & notifications" description="Used by inquiry replies and announcement emails. The API key itself lives only on the server.">
        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <Label>Send emails (master switch)</Label>
          <Switch checked={f['email.enabled'] !== false} onCheckedChange={(v) => save({ 'email.enabled': v }, v ? 'Emails enabled' : 'Emails disabled')} />
        </div>
        <div className="space-y-2"><Label>"From" address (must be a domain verified with your email provider)</Label>
          <Input placeholder="Axara Music Academy <info@yourdomain.com>" maxLength={200} value={f['email.from_address'] ?? ''} onChange={(e) => set('email.from_address', e.target.value)} /></div>
        <Button onClick={() => save({ 'email.from_address': f['email.from_address'] ?? '' }, 'Email settings saved')}>Save email settings</Button>
      </Section>

      <Section title="File uploads" description="Applied to the real storage buckets, so the server rejects oversize or wrong-type files regardless of the browser.">
        {BUCKETS.map((b) => limits[b.id] && (
          <div key={b.id} className="rounded-lg border border-border p-3 space-y-3">
            <div className="font-medium text-sm">{b.label}</div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2"><Label className="text-xs">Max size (MB)</Label>
                <Input type="number" min={0.01} max={50} step={0.5} className="w-24" value={limits[b.id].mb}
                  onChange={(e) => setLimits((p) => ({ ...p, [b.id]: { ...p[b.id], mb: Number(e.target.value) } }))} /></div>
              {MIME_CHOICES.map(([mime, label]) => (
                <label key={mime} className="flex items-center gap-1.5 text-sm">
                  <Checkbox checked={limits[b.id].mimes.includes(mime)}
                    onCheckedChange={(c) => setLimits((p) => ({ ...p, [b.id]: { ...p[b.id], mimes: c ? [...p[b.id].mimes, mime] : p[b.id].mimes.filter((x) => x !== mime) } }))} />{label}
                </label>
              ))}
              <Button size="sm" onClick={() => saveBucket(b.id)}>Save</Button>
            </div>
          </div>
        ))}
      </Section>

      <Section title="Sessions" description="Sign out signed-in users after a period of inactivity in their browser. (Token lifetime itself is set in your Supabase project's Auth settings.)">
        <div className="flex items-center gap-2"><Label>Idle timeout (minutes, 0 = never)</Label>
          <Input type="number" min={0} max={1440} className="w-28" value={f['security.idle_timeout_minutes'] ?? 0}
            onChange={(e) => set('security.idle_timeout_minutes', Number(e.target.value))} />
          <Button onClick={() => save({ 'security.idle_timeout_minutes': Number(f['security.idle_timeout_minutes'] ?? 0) }, 'Session setting saved')}>Save</Button>
        </div>
      </Section>

      <Section title="API integrations" description="Shows whether each secret is configured on the server. Secret values are never sent to the browser. Set them with `supabase secrets set`.">
        {!integrations ? <p className="text-sm text-muted-foreground">Checking…</p> : integrations.error ? (
          <p className="text-sm text-destructive">Could not check: {integrations.error} (is the dev-admin function deployed?)</p>
        ) : (
          <div className="space-y-2">
            {[
              ['RESEND_API_KEY', 'Email provider key', integrations.email_key],
              ['AI_API_KEY', 'Chatbot AI provider key', integrations.ai_key],
              ['SUPABASE_SERVICE_ROLE_KEY', 'Service role key (server only)', integrations.service_role],
            ].map(([name, label, ok]) => (
              <div key={name as string} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                <div><span className="font-medium">{label}</span> <code className="text-xs text-muted-foreground ml-2">{name}</code></div>
                {ok ? <Badge className="gap-1"><CheckCircle2 className="w-3 h-3" />Configured</Badge> : <Badge variant="destructive" className="gap-1"><XCircle className="w-3 h-3" />Missing</Badge>}
              </div>
            ))}
            <p className="text-xs text-muted-foreground">AI endpoint: {integrations.ai_url} · default model: {integrations.ai_model}</p>
          </div>
        )}
        <Button variant="outline" size="sm" onClick={loadIntegrations}>Re-check</Button>
      </Section>
    </div>
  );
};
export default SystemTab;
