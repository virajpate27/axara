import { useEffect, useState, useCallback } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { MoreHorizontal, Search, History } from 'lucide-react';
import { sb } from '@/integrations/supabase/dev';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Section, errMsg } from './common';

type U = { user_id: string; email: string; full_name: string | null; student_id: string | null; created_at: string; last_sign_in_at: string | null; roles: string[]; status: string };
type Action = { user: U; kind: 'grant' | 'revoke' | 'status'; role?: string; status?: string };

const UsersTab = () => {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<U[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const [history, setHistory] = useState<{ user: U; rows: any[] } | null>(null);

  const load = useCallback(async (search = '') => {
    setLoading(true);
    const { data, error } = await sb.rpc('dev_list_users', { p_search: search, p_limit: 300 });
    if (error) toast.error(`Could not load users: ${error.message}`); else setUsers(data ?? []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setTimeout(() => load(q), 300); return () => clearTimeout(t); }, [q, load]);

  const run = async () => {
    if (!action) return;
    const { user, kind } = action;
    let error: any = null;
    if (kind === 'grant') ({ error } = await sb.from('user_roles').insert({ user_id: user.user_id, role: action.role }));
    if (kind === 'revoke') ({ error } = await sb.from('user_roles').delete().eq('user_id', user.user_id).eq('role', action.role));
    if (kind === 'status') ({ error } = await sb.rpc('dev_set_account_status', { p_user: user.user_id, p_status: action.status, p_reason: reason || null }));
    if (error) toast.error(`Failed: ${errMsg(error)}`);
    else toast.success(kind === 'status' ? `Account ${action.status}` : `Role ${kind === 'grant' ? 'granted' : 'revoked'}`);
    setAction(null); setTyped(''); setReason('');
    load(q);
  };

  const openHistory = async (u: U) => {
    const { data, error } = await sb.from('login_history').select('created_at, user_agent').eq('user_id', u.user_id).order('created_at', { ascending: false }).limit(25);
    if (error) toast.error(error.message); else setHistory({ user: u, rows: data ?? [] });
  };

  // Sensitive = anything touching developer access or locking someone out.
  const needsTyping = action && (action.role === 'developer' || (action.kind === 'status' && action.status !== 'active'));
  const canRun = !needsTyping || typed.trim().toLowerCase() === action?.user.email.toLowerCase();
  const describe = () => {
    if (!action) return '';
    if (action.kind === 'status') return action.status === 'active' ? 'This will let the user sign in again.' :
      `This will immediately ${action.status} the account and sign the user out everywhere. They will not be able to log in until reactivated.`;
    if (action.role === 'developer') return action.kind === 'grant'
      ? 'Developers can change website settings, roles, and see audit logs. Only grant this to people you fully trust.'
      : 'This removes developer access (admin access is kept).';
    return `This ${action.kind === 'grant' ? 'grants' : 'removes'} the ${action.role} role.`;
  };

  const roleBadge = (r: string) => <Badge key={r} variant={r === 'developer' ? 'default' : r === 'admin' ? 'secondary' : 'outline'}>{r}</Badge>;

  return (
    <Section title="User management" description="Students, administrators and developers. Every change is enforced by the database and recorded in the audit log.">
      <div className="relative max-w-sm"><Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search name, email or student ID" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="overflow-x-auto"><Table>
        <TableHeader><TableRow><TableHead>User</TableHead><TableHead>Roles</TableHead><TableHead>Status</TableHead><TableHead>Last sign-in</TableHead><TableHead>Joined</TableHead><TableHead className="w-10" /></TableRow></TableHeader>
        <TableBody>
          {loading && <TableRow><TableCell colSpan={6} className="text-muted-foreground">Loading…</TableCell></TableRow>}
          {!loading && users.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground">No users found.</TableCell></TableRow>}
          {users.map((u) => {
            const isMe = u.user_id === me?.id;
            return (
              <TableRow key={u.user_id}>
                <TableCell><div className="font-medium">{u.full_name ?? '—'} {isMe && <span className="text-xs text-muted-foreground">(you)</span>}</div>
                  <div className="text-xs text-muted-foreground">{u.email}{u.student_id ? ` · ${u.student_id}` : ''}</div></TableCell>
                <TableCell><div className="flex gap-1 flex-wrap">{u.roles.map(roleBadge)}</div></TableCell>
                <TableCell>{u.status === 'active' ? <Badge variant="outline">active</Badge> : <Badge variant="destructive">{u.status}</Badge>}</TableCell>
                <TableCell className="text-sm">{u.last_sign_in_at ? format(new Date(u.last_sign_in_at), 'dd MMM yyyy, HH:mm') : 'never'}</TableCell>
                <TableCell className="text-sm">{format(new Date(u.created_at), 'dd MMM yyyy')}</TableCell>
                <TableCell>
                  <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="w-4 h-4" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => openHistory(u)}><History className="w-4 h-4 mr-2" />Login history</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {(['admin', 'developer'] as const).map((role) => u.roles.includes(role)
                        ? <DropdownMenuItem key={role} disabled={isMe && role === 'developer'} onClick={() => setAction({ user: u, kind: 'revoke', role })}>Remove {role} role</DropdownMenuItem>
                        : <DropdownMenuItem key={role} onClick={() => setAction({ user: u, kind: 'grant', role })}>Make {role}</DropdownMenuItem>)}
                      <DropdownMenuSeparator />
                      {u.status !== 'active' && <DropdownMenuItem onClick={() => setAction({ user: u, kind: 'status', status: 'active' })}>Reactivate account</DropdownMenuItem>}
                      {u.status !== 'suspended' && <DropdownMenuItem disabled={isMe} onClick={() => setAction({ user: u, kind: 'status', status: 'suspended' })}>Suspend account</DropdownMenuItem>}
                      {u.status !== 'deactivated' && <DropdownMenuItem disabled={isMe} onClick={() => setAction({ user: u, kind: 'status', status: 'deactivated' })}>Deactivate account</DropdownMenuItem>}
                    </DropdownMenuContent></DropdownMenu>
                </TableCell>
              </TableRow>);
          })}
        </TableBody></Table></div>

      <Dialog open={!!action} onOpenChange={(o) => { if (!o) { setAction(null); setTyped(''); setReason(''); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Confirm change for {action?.user.full_name ?? action?.user.email}</DialogTitle><DialogDescription>{describe()}</DialogDescription></DialogHeader>
          {action?.kind === 'status' && action.status !== 'active' && <Input placeholder="Reason (optional, recorded in audit log)" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}
          {needsTyping && <div className="space-y-2"><p className="text-sm">Type <b>{action?.user.email}</b> to confirm:</p><Input value={typed} onChange={(e) => setTyped(e.target.value)} /></div>}
          <DialogFooter><Button variant="outline" onClick={() => setAction(null)}>Cancel</Button><Button disabled={!canRun} onClick={run}>Confirm</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!history} onOpenChange={(o) => !o && setHistory(null)}>
        <DialogContent><DialogHeader><DialogTitle>Login history - {history?.user.email}</DialogTitle><DialogDescription>Most recent sign-ins</DialogDescription></DialogHeader>
          <div className="max-h-80 overflow-y-auto space-y-2">
            {history?.rows.length === 0 && <p className="text-sm text-muted-foreground">No sign-ins recorded since login tracking was enabled.</p>}
            {history?.rows.map((r, i) => <div key={i} className="text-sm border-b border-border pb-2"><div>{format(new Date(r.created_at), 'dd MMM yyyy, HH:mm:ss')}</div><div className="text-xs text-muted-foreground break-words">{r.user_agent}</div></div>)}
          </div></DialogContent></Dialog>
    </Section>
  );
};
export default UsersTab;
