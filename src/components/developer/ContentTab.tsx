import { useEffect, useState, useCallback } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Plus, Trash2, Check, X } from 'lucide-react';
import { sb } from '@/integrations/supabase/dev';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DEFAULTS } from '@/hooks/useSiteSettings';
import { Section, Confirm, useAllSettings, errMsg } from './common';

type Pending = { kind: 'announcement' | 'review' | 'gallery'; row: any } | null;

const ContentTab = () => {
  const { values, loading, save } = useAllSettings();
  const [f, setF] = useState<Record<string, any>>({});
  useEffect(() => { if (!loading) setF(values); }, [loading, values]);
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));

  const [ann, setAnn] = useState<any[]>([]); const [reviews, setReviews] = useState<any[]>([]); const [gallery, setGallery] = useState<any[]>([]);
  const [newAnn, setNewAnn] = useState({ title: '', message: '' });
  const [pending, setPending] = useState<Pending>(null);

  const load = useCallback(async () => {
    const [a, r, g] = await Promise.all([
      sb.from('announcements').select('*').order('created_at', { ascending: false }).limit(100),
      sb.from('reviews').select('*').order('created_at', { ascending: false }).limit(100),
      sb.from('gallery_images').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    [a, r, g].forEach((x) => x.error && toast.error(x.error.message));
    setAnn(a.data ?? []); setReviews(r.data ?? []); setGallery(g.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const done = (error: any, ok: string) => { error ? toast.error(errMsg(error)) : toast.success(ok); load(); };

  const addAnnouncement = async () => {
    if (!newAnn.title.trim() || !newAnn.message.trim()) { toast.error('Title and message are required'); return; }
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await sb.from('announcements').insert({ title: newAnn.title.trim(), message: newAnn.message.trim(), created_by: user?.id });
    if (!error) setNewAnn({ title: '', message: '' });
    done(error, 'Announcement published');
  };
  const confirmDelete = async () => {
    if (!pending) return;
    const { kind, row } = pending;
    if (kind === 'announcement') done((await sb.from('announcements').delete().eq('id', row.id)).error, 'Announcement deleted');
    if (kind === 'review') done((await sb.from('reviews').delete().eq('id', row.id)).error, 'Review deleted');
    if (kind === 'gallery') {
      const m = String(row.image_url).match(/\/gallery\/(.+)$/);
      if (m) await supabase.storage.from('gallery').remove([decodeURIComponent(m[1])]);   // best effort: also remove the file
      done((await sb.from('gallery_images').delete().eq('id', row.id)).error, 'Image deleted');
    }
    setPending(null);
  };

  const contact = { ...DEFAULTS.contact, ...(f['contact.info'] ?? {}) };
  const faqs: { q: string; a: string }[] = Array.isArray(f['content.faqs']) ? f['content.faqs'] : [];

  return (
    <Tabs defaultValue="text" className="space-y-4">
      <TabsList className="flex-wrap h-auto">
        <TabsTrigger value="text">Page text</TabsTrigger><TabsTrigger value="contact">Contact info</TabsTrigger><TabsTrigger value="faq">FAQs</TabsTrigger>
        <TabsTrigger value="announcements">Announcements</TabsTrigger><TabsTrigger value="reviews">Reviews</TabsTrigger><TabsTrigger value="gallery">Gallery</TabsTrigger>
      </TabsList>

      <TabsContent value="text"><Section title="Home page text" description="Blank = the original text. Shown in the hero banner on the home page.">
        {[
          ['hero.badge', 'Badge line', 'Nurturing Musical Excellence Since 1995'],
          ['hero.title_plain', 'Headline (plain part)', 'Discover the'],
          ['hero.title_highlight', 'Headline (gold highlighted part)', 'Magic of Music'],
        ].map(([k, label, ph]) => (
          <div key={k} className="space-y-2"><Label>{label}</Label><Input maxLength={120} placeholder={ph} value={f[k] ?? ''} onChange={(e) => set(k, e.target.value)} /></div>))}
        <div className="space-y-2"><Label>Sub-heading</Label><Textarea rows={3} maxLength={400} placeholder="Learn Tabla, Classical Vocal, Harmonium, Guitar and more…" value={f['hero.subtitle'] ?? ''} onChange={(e) => set('hero.subtitle', e.target.value)} /></div>
        <Button onClick={() => save({ 'hero.badge': f['hero.badge'] ?? '', 'hero.title_plain': f['hero.title_plain'] ?? '', 'hero.title_highlight': f['hero.title_highlight'] ?? '', 'hero.subtitle': f['hero.subtitle'] ?? '' }, 'Home page text saved')}>Save text</Button>
      </Section></TabsContent>

      <TabsContent value="contact"><Section title="Contact information" description="Shown in the website footer.">
        {(['address', 'phone', 'email'] as const).map((k) => (
          <div key={k} className="space-y-2"><Label className="capitalize">{k}</Label>
            <Input maxLength={200} value={contact[k] ?? ''} onChange={(e) => set('contact.info', { ...contact, [k]: e.target.value })} /></div>))}
        <Button onClick={() => {
          if (contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) { toast.error('Enter a valid email address'); return; }
          save({ 'contact.info': contact }, 'Contact information saved');
        }}>Save contact info</Button>
      </Section></TabsContent>

      <TabsContent value="faq"><Section title="FAQs" description="A 'Frequently Asked Questions' section appears on the home page once at least one is added.">
        {faqs.map((x, i) => (
          <div key={i} className="rounded-lg border border-border p-3 space-y-2">
            <Input placeholder="Question" maxLength={200} value={x.q} onChange={(e) => set('content.faqs', faqs.map((y, j) => (j === i ? { ...y, q: e.target.value } : y)))} />
            <Textarea placeholder="Answer" rows={2} maxLength={1000} value={x.a} onChange={(e) => set('content.faqs', faqs.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))} />
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => set('content.faqs', faqs.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4 mr-1" />Remove</Button>
          </div>))}
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2" onClick={() => set('content.faqs', [...faqs, { q: '', a: '' }])}><Plus className="w-4 h-4" />Add FAQ</Button>
          <Button onClick={() => save({ 'content.faqs': faqs.filter((x) => x.q.trim() && x.a.trim()) }, 'FAQs saved')}>Save FAQs</Button>
        </div>
      </Section></TabsContent>

      <TabsContent value="announcements"><Section title="Announcements" description="Students see active announcements on their dashboard.">
        <div className="grid gap-2"><Input placeholder="Title" maxLength={150} value={newAnn.title} onChange={(e) => setNewAnn({ ...newAnn, title: e.target.value })} />
          <Textarea placeholder="Message" rows={2} maxLength={1500} value={newAnn.message} onChange={(e) => setNewAnn({ ...newAnn, message: e.target.value })} />
          <Button className="w-fit gap-2" onClick={addAnnouncement}><Plus className="w-4 h-4" />Publish</Button></div>
        {ann.map((a) => (
          <div key={a.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
            <div><div className="font-medium text-sm">{a.title}</div><div className="text-xs text-muted-foreground">{a.message}</div><div className="text-xs text-muted-foreground mt-1">{format(new Date(a.created_at), 'dd MMM yyyy')}</div></div>
            <div className="flex items-center gap-2"><Switch checked={a.is_active} onCheckedChange={async (v) => done((await sb.from('announcements').update({ is_active: v }).eq('id', a.id)).error, v ? 'Visible' : 'Hidden')} />
              <Button variant="ghost" size="icon" onClick={() => setPending({ kind: 'announcement', row: a })}><Trash2 className="w-4 h-4 text-destructive" /></Button></div>
          </div>))}
      </Section></TabsContent>

      <TabsContent value="reviews"><Section title="Reviews" description="Only approved reviews are public (enforced by the database).">
        {reviews.length === 0 && <p className="text-sm text-muted-foreground">No reviews yet.</p>}
        {reviews.map((r) => (
          <div key={r.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
            <div><div className="font-medium text-sm">{r.name} <span className="text-muted-foreground">· {'★'.repeat(r.rating)}</span> <Badge variant={r.status === 'approved' ? 'default' : 'outline'}>{r.status}</Badge></div>
              <div className="text-sm mt-1">{r.message}</div></div>
            <div className="flex gap-1 shrink-0">
              <Button variant="ghost" size="icon" title="Approve" onClick={async () => done((await sb.from('reviews').update({ status: 'approved' }).eq('id', r.id)).error, 'Review approved')}><Check className="w-4 h-4" /></Button>
              <Button variant="ghost" size="icon" title="Reject" onClick={async () => done((await sb.from('reviews').update({ status: 'rejected' }).eq('id', r.id)).error, 'Review rejected')}><X className="w-4 h-4" /></Button>
              <Button variant="ghost" size="icon" onClick={() => setPending({ kind: 'review', row: r })}><Trash2 className="w-4 h-4 text-destructive" /></Button></div>
          </div>))}
      </Section></TabsContent>

      <TabsContent value="gallery"><Section title="Gallery images" description="Upload new images from the Admin Panel; remove them here.">
        <div className="grid sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {gallery.map((g) => (
            <div key={g.id} className="relative group rounded-lg overflow-hidden border border-border">
              <img src={g.image_url} alt={g.title ?? ''} className="aspect-square object-cover w-full" />
              <Button variant="destructive" size="icon" className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => setPending({ kind: 'gallery', row: g })}><Trash2 className="w-4 h-4" /></Button>
              {g.title && <div className="text-xs p-1.5 truncate">{g.title}</div>}
            </div>))}
          {gallery.length === 0 && <p className="text-sm text-muted-foreground">No images.</p>}
        </div>
      </Section></TabsContent>

      <Confirm open={!!pending} onOpenChange={(o) => !o && setPending(null)} destructive confirmLabel="Delete" title={`Delete this ${pending?.kind}?`}
        description="This cannot be undone." onConfirm={confirmDelete} />
    </Tabs>
  );
};
export default ContentTab;
