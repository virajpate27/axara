import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Search } from 'lucide-react';
import { sb } from '@/integrations/supabase/dev';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Section } from './common';

const SecurityTab = () => {
  const [audit, setAudit] = useState<any[]>([]); const [logins, setLogins] = useState<any[]>([]); const [events, setEvents] = useState<any[]>([]);
  const [names, setNames] = useState<Record<string, string>>({}); const [q, setQ] = useState('');

  useEffect(() => { (async () => {
    const [a, l, e, u] = await Promise.all([
      sb.from('audit_log').select('*').order('created_at', { ascending: false }).limit(300),
      sb.from('login_history').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('system_events').select('*').order('created_at', { ascending: false }).limit(100),
      sb.rpc('dev_list_users', { p_search: '', p_limit: 1000 }),
    ]);
    [a, l, e, u].forEach((x: any) => x.error && toast.error(x.error.message));
    setAudit(a.data ?? []); setLogins(l.data ?? []); setEvents(e.data ?? []);
    const m: Record<string, string> = {}; (u.data ?? []).forEach((x: any) => { m[x.user_id] = x.email; }); setNames(m);
  })(); }, []);

  const who = (id: string | null) => (id ? names[id] ?? id.slice(0, 8) : 'system / database');
  const shown = audit.filter((r) => !q || JSON.stringify([r.action, r.target_type, r.target_id, names[r.actor_id]]).toLowerCase().includes(q.toLowerCase()));

  return (
    <Tabs defaultValue="audit" className="space-y-4">
      <TabsList><TabsTrigger value="audit">Audit log</TabsTrigger><TabsTrigger value="logins">Login history</TabsTrigger><TabsTrigger value="events">System events</TabsTrigger></TabsList>
      <TabsContent value="audit"><Section title="Audit log" description="Append-only record of settings, role, account-status and course changes, written by the database itself. It cannot be edited or deleted, even by developers.">
        <div className="relative max-w-sm"><Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" /><Input className="pl-9" placeholder="Filter (who, what, target)" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>When</TableHead><TableHead>Who</TableHead><TableHead>Action</TableHead><TableHead>Target</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
          <TableBody>{shown.map((r) => (
            <TableRow key={r.id}><TableCell className="text-xs whitespace-nowrap">{format(new Date(r.created_at), 'dd MMM yy, HH:mm:ss')}</TableCell>
              <TableCell className="text-sm">{who(r.actor_id)}</TableCell><TableCell><Badge variant="outline">{r.action}</Badge></TableCell>
              <TableCell className="text-sm">{r.target_type}<div className="text-xs text-muted-foreground">{r.target_id ? (names[r.target_id] ?? r.target_id) : ''}</div></TableCell>
              <TableCell><details className="text-xs"><summary className="cursor-pointer text-muted-foreground">view</summary><pre className="whitespace-pre-wrap break-all max-w-md mt-1">{JSON.stringify(r.details, null, 1)}</pre></details></TableCell></TableRow>))}
            {shown.length === 0 && <TableRow><TableCell colSpan={5} className="text-muted-foreground">Nothing recorded.</TableCell></TableRow>}</TableBody></Table></div>
      </Section></TabsContent>
      <TabsContent value="logins"><Section title="Login history" description="Sign-ins recorded since this feature was enabled.">
        <Table><TableHeader><TableRow><TableHead>When</TableHead><TableHead>User</TableHead><TableHead>Browser</TableHead></TableRow></TableHeader>
          <TableBody>{logins.map((r) => <TableRow key={r.id}><TableCell className="text-xs whitespace-nowrap">{format(new Date(r.created_at), 'dd MMM yy, HH:mm:ss')}</TableCell><TableCell className="text-sm">{who(r.user_id)}</TableCell><TableCell className="text-xs text-muted-foreground max-w-xs truncate">{r.user_agent}</TableCell></TableRow>)}
            {logins.length === 0 && <TableRow><TableCell colSpan={3} className="text-muted-foreground">No sign-ins recorded yet.</TableCell></TableRow>}</TableBody></Table>
      </Section></TabsContent>
      <TabsContent value="events"><Section title="System events" description="Errors from the email and chatbot integrations.">
        <Table><TableHeader><TableRow><TableHead>When</TableHead><TableHead>Level</TableHead><TableHead>Source</TableHead><TableHead>Message</TableHead></TableRow></TableHeader>
          <TableBody>{events.map((r) => <TableRow key={r.id}><TableCell className="text-xs whitespace-nowrap">{format(new Date(r.created_at), 'dd MMM yy, HH:mm')}</TableCell><TableCell><Badge variant={r.level === 'error' ? 'destructive' : 'secondary'}>{r.level}</Badge></TableCell><TableCell>{r.source}</TableCell><TableCell className="text-sm break-words max-w-lg">{r.message}</TableCell></TableRow>)}
            {events.length === 0 && <TableRow><TableCell colSpan={4} className="text-muted-foreground">No events.</TableCell></TableRow>}</TableBody></Table>
      </Section></TabsContent>
    </Tabs>
  );
};
export default SecurityTab;
