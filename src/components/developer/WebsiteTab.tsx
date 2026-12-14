import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Upload } from 'lucide-react';
import { sb } from '@/integrations/supabase/dev';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { TOGGLEABLE_PAGES, DEFAULTS } from '@/hooks/useSiteSettings';
import { Section, useAllSettings, hslToHex, hexToHsl, errMsg } from './common';

const COLOURS = [
  { key: 'brand.primary_color', label: 'Primary colour', fallback: '#1f2a5a' },
  { key: 'brand.secondary_color', label: 'Secondary colour', fallback: '#bf9a33' },
  { key: 'brand.accent_color', label: 'Accent colour', fallback: '#e0ae3b' },
];

const WebsiteTab = () => {
  const { values, loading, save } = useAllSettings();
  const [f, setF] = useState<Record<string, any>>({});
  const [uploading, setUploading] = useState<string | null>(null);
  useEffect(() => { if (!loading) setF(values); }, [loading, values]);
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));
  const str = (k: string, d = '') => (typeof f[k] === 'string' ? f[k] : d);

  const upload = async (key: 'site.logo_url' | 'site.favicon_url', file?: File) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error('Image must be under 2 MB'); return; }
    if (!/^image\/(png|jpeg|webp|gif|svg\+xml|x-icon|vnd.microsoft.icon)$/.test(file.type)) { toast.error('Please choose an image file'); return; }
    setUploading(key);
    try {
      const path = `branding/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error } = await supabase.storage.from('gallery').upload(path, file);
      if (error) throw error;
      set(key, supabase.storage.from('gallery').getPublicUrl(path).data.publicUrl);
      toast.success('Image uploaded - press "Save branding" to apply it');
    } catch (e) { toast.error(`Upload failed: ${errMsg(e)}`); }
    setUploading(null);
  };

  const hidden: string[] = Array.isArray(f['nav.hidden_pages']) ? f['nav.hidden_pages'] : [];

  return (
    <div className="space-y-6">
      <Section title="Branding" description="Name, logo and favicon shown across the website, browser tab and emails' sender name.">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-2"><Label>Website name</Label>
            <Input value={str('site.name', DEFAULTS.siteName)} maxLength={80} onChange={(e) => set('site.name', e.target.value)} /></div>
          <div className="space-y-2"><Label>Browser tab title</Label>
            <Input value={str('site.title')} maxLength={120} onChange={(e) => set('site.title', e.target.value)} /></div>
        </div>
        <div className="space-y-2"><Label>Description (search engines)</Label>
          <Textarea rows={2} maxLength={300} value={str('site.description')} onChange={(e) => set('site.description', e.target.value)} /></div>
        <div className="grid md:grid-cols-2 gap-4">
          {(['site.logo_url', 'site.favicon_url'] as const).map((k) => (
            <div key={k} className="space-y-2">
              <Label>{k === 'site.logo_url' ? 'Logo' : 'Favicon'}</Label>
              <div className="flex gap-2">
                <Input placeholder="https://… or upload" value={str(k)} onChange={(e) => set(k, e.target.value || null)} />
                <label className="inline-flex">
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => upload(k, e.target.files?.[0])} />
                  <Button type="button" variant="outline" size="icon" asChild disabled={uploading === k}><span><Upload className="w-4 h-4" /></span></Button>
                </label>
              </div>
              {str(k) && <img src={str(k)} alt="" className="h-10 w-10 object-contain rounded border border-border" />}
            </div>
          ))}
        </div>
        <Button onClick={() => save({
          'site.name': str('site.name', DEFAULTS.siteName), 'site.title': str('site.title'), 'site.description': str('site.description'),
          'site.logo_url': f['site.logo_url'] || null, 'site.favicon_url': f['site.favicon_url'] || null,
        }, 'Branding saved - live on the website')}>Save branding</Button>
      </Section>

      <Section title="Colours & theme" description="Leave a colour on 'default' to keep the original design. Changes apply to the whole site instantly.">
        <div className="grid md:grid-cols-3 gap-4">
          {COLOURS.map((c) => (
            <div key={c.key} className="space-y-2">
              <Label>{c.label}</Label>
              <div className="flex items-center gap-2">
                <input type="color" className="h-10 w-14 rounded border border-border bg-transparent"
                  value={hslToHex(f[c.key], c.fallback)} onChange={(e) => set(c.key, hexToHsl(e.target.value))} />
                <span className="text-xs text-muted-foreground">{f[c.key] ? f[c.key] : 'default'}</span>
                {f[c.key] && <Button variant="ghost" size="sm" onClick={() => set(c.key, null)}>Reset</Button>}
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div><Label>Dark mode</Label><p className="text-xs text-muted-foreground">Default theme for all visitors.</p></div>
          <Switch checked={f['theme.mode'] === 'dark'} onCheckedChange={(v) => set('theme.mode', v ? 'dark' : 'light')} />
        </div>
        <Button onClick={() => save({
          'brand.primary_color': f['brand.primary_color'] ?? null, 'brand.secondary_color': f['brand.secondary_color'] ?? null,
          'brand.accent_color': f['brand.accent_color'] ?? null, 'theme.mode': f['theme.mode'] === 'dark' ? 'dark' : 'light',
        }, 'Colours & theme saved')}>Save colours & theme</Button>
      </Section>

      <Section title="Footer" description="Text in the website footer. Contact details are edited under Content.">
        <div className="space-y-2"><Label>Footer description</Label>
          <Textarea rows={3} maxLength={500} value={str('site.footer_text', DEFAULTS.footerText)} onChange={(e) => set('site.footer_text', e.target.value)} /></div>
        <div className="space-y-2"><Label>Copyright line (blank = automatic "© year name. All rights reserved.")</Label>
          <Input maxLength={200} value={str('site.copyright_text')} onChange={(e) => set('site.copyright_text', e.target.value || null)} /></div>
        <Button onClick={() => save({ 'site.footer_text': str('site.footer_text', DEFAULTS.footerText), 'site.copyright_text': f['site.copyright_text'] || null }, 'Footer saved')}>Save footer</Button>
      </Section>

      <Section title="Navigation & page visibility" description="Turn pages off to remove them from the menu and make them unreachable for visitors (admins can still open them).">
        <div className="space-y-2">
          {TOGGLEABLE_PAGES.map((p) => (
            <div key={p.path} className="flex items-center justify-between rounded-lg border border-border p-3">
              <div><span className="font-medium text-sm">{p.label}</span><span className="text-xs text-muted-foreground ml-2">{p.path}</span></div>
              <Switch checked={!hidden.includes(p.path)}
                onCheckedChange={(on) => set('nav.hidden_pages', on ? hidden.filter((x) => x !== p.path) : [...hidden, p.path])} />
            </div>
          ))}
        </div>
        <Button onClick={() => save({ 'nav.hidden_pages': hidden }, 'Navigation saved')}>Save navigation</Button>
      </Section>
    </div>
  );
};
export default WebsiteTab;
