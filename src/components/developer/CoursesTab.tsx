import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { sb } from '@/integrations/supabase/dev';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Section, Confirm, errMsg } from './common';

const BLANK = { name: '', description: '', duration: '', fees: '', level: 'beginner', category: '', teacher: '', class_timing: '', image_url: '', is_active: true, enrollment_open: true };

const CoursesTab = () => {
  const [rows, setRows] = useState<any[]>([]);
  const [edit, setEdit] = useState<any | null>(null);
  const [del, setDel] = useState<any | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb.from('courses').select('*').order('created_at', { ascending: true });
    if (error) toast.error(error.message); else setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    if (!edit.name?.trim()) { toast.error('Course name is required'); return; }
    const fees = edit.fees === '' || edit.fees == null ? null : Number(edit.fees);
    if (fees !== null && (isNaN(fees) || fees < 0)) { toast.error('Fees must be a positive number'); return; }
    const payload = {
      name: edit.name.trim(), description: edit.description || null, duration: edit.duration || null, fees,
      level: edit.level, category: edit.category || null, teacher: edit.teacher || null, class_timing: edit.class_timing || null,
      image_url: edit.image_url || null, is_active: !!edit.is_active, enrollment_open: !!edit.enrollment_open,
    };
    const { error } = edit.id ? await sb.from('courses').update(payload).eq('id', edit.id) : await sb.from('courses').insert(payload);
    if (error) { toast.error(`Save failed: ${errMsg(error)}`); return; }
    toast.success(edit.id ? 'Course updated' : 'Course created'); setEdit(null); load();
  };
  const toggle = async (c: any, field: 'is_active' | 'enrollment_open') => {
    const { error } = await sb.from('courses').update({ [field]: !c[field] }).eq('id', c.id);
    if (error) toast.error(errMsg(error)); else load();
  };
  const remove = async () => {
    const { error } = await sb.from('courses').delete().eq('id', del.id);
    if (error) toast.error(`Delete failed: ${errMsg(error)}`); else toast.success('Course deleted');
    setDel(null); load();
  };
  const set = (k: string, v: any) => setEdit((p: any) => ({ ...p, [k]: v }));

  return (
    <Section title="Courses" description="'Published' controls whether visitors can see a course. 'Enrolling' is enforced by the database: students cannot enrol in a closed course.">
      <Button className="gap-2" onClick={() => setEdit({ ...BLANK })}><Plus className="w-4 h-4" />Add course</Button>
      <div className="overflow-x-auto"><Table>
        <TableHeader><TableRow><TableHead>Course</TableHead><TableHead>Level</TableHead><TableHead>Fees</TableHead><TableHead>Published</TableHead><TableHead>Enrolling</TableHead><TableHead className="w-24" /></TableRow></TableHeader>
        <TableBody>{rows.map((c) => (
          <TableRow key={c.id}>
            <TableCell><div className="font-medium">{c.name}</div><div className="text-xs text-muted-foreground">{c.category ?? 'No category'}{c.teacher ? ` · ${c.teacher}` : ''}</div></TableCell>
            <TableCell><Badge variant="outline">{c.level}</Badge></TableCell>
            <TableCell>{c.fees != null ? `₹${Number(c.fees).toLocaleString('en-IN')}` : '—'}</TableCell>
            <TableCell><Switch checked={c.is_active} onCheckedChange={() => toggle(c, 'is_active')} /></TableCell>
            <TableCell><Switch checked={c.enrollment_open} onCheckedChange={() => toggle(c, 'enrollment_open')} /></TableCell>
            <TableCell><div className="flex gap-1">
              <Button variant="ghost" size="icon" onClick={() => setEdit({ ...c, fees: c.fees ?? '' })}><Pencil className="w-4 h-4" /></Button>
              <Button variant="ghost" size="icon" onClick={() => setDel(c)}><Trash2 className="w-4 h-4 text-destructive" /></Button></div></TableCell>
          </TableRow>))}</TableBody></Table></div>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{edit?.id ? 'Edit course' : 'Add course'}</DialogTitle></DialogHeader>
          {edit && <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2 md:col-span-2"><Label>Name *</Label><Input maxLength={120} value={edit.name} onChange={(e) => set('name', e.target.value)} /></div>
            <div className="space-y-2 md:col-span-2"><Label>Description</Label><Textarea rows={3} maxLength={2000} value={edit.description ?? ''} onChange={(e) => set('description', e.target.value)} /></div>
            <div className="space-y-2"><Label>Category</Label><Input maxLength={60} value={edit.category ?? ''} onChange={(e) => set('category', e.target.value)} /></div>
            <div className="space-y-2"><Label>Level</Label>
              <Select value={edit.level} onValueChange={(v) => set('level', v)}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="beginner">Beginner</SelectItem><SelectItem value="intermediate">Intermediate</SelectItem><SelectItem value="advanced">Advanced</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Duration</Label><Input value={edit.duration ?? ''} onChange={(e) => set('duration', e.target.value)} /></div>
            <div className="space-y-2"><Label>Fees (₹)</Label><Input type="number" min={0} value={edit.fees ?? ''} onChange={(e) => set('fees', e.target.value)} /></div>
            <div className="space-y-2"><Label>Teacher</Label><Input value={edit.teacher ?? ''} onChange={(e) => set('teacher', e.target.value)} /></div>
            <div className="space-y-2"><Label>Class timing</Label><Input value={edit.class_timing ?? ''} onChange={(e) => set('class_timing', e.target.value)} /></div>
            <div className="space-y-2 md:col-span-2"><Label>Image URL</Label><Input placeholder="https://…" value={edit.image_url ?? ''} onChange={(e) => set('image_url', e.target.value)} /></div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3"><Label>Published</Label><Switch checked={edit.is_active} onCheckedChange={(v) => set('is_active', v)} /></div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3"><Label>Open for enrollment</Label><Switch checked={edit.enrollment_open} onCheckedChange={(v) => set('enrollment_open', v)} /></div>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={submit}>Save course</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive confirmLabel="Delete course" title={`Delete "${del?.name}"?`}
        description="This permanently deletes the course AND all enrollments, exam registrations and results linked to it. Consider un-publishing it instead." onConfirm={remove} />
    </Section>
  );
};
export default CoursesTab;
