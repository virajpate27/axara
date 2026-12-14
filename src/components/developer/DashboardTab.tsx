import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Users, GraduationCap, BookOpen, ClipboardList, Database, HardDrive, AlertTriangle, ShieldCheck, RefreshCw } from 'lucide-react';
import { sb } from '@/integrations/supabase/dev';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { fmtBytes } from './common';

const Stat = ({ icon: Icon, label, value, sub }: { icon: any; label: string; value: React.ReactNode; sub?: string }) => (
  <Card><CardContent className="pt-6 flex items-start gap-3">
    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"><Icon className="w-5 h-5 text-primary" /></div>
    <div><div className="text-2xl font-bold font-display">{value}</div><div className="text-sm text-muted-foreground">{label}</div>{sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}</div>
  </CardContent></Card>
);

const DashboardTab = () => {
  const [s, setS] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    const { data, error } = await sb.rpc('dev_dashboard_stats');
    if (error) toast.error(`Could not load dashboard: ${error.message}`); else setS(data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);
  if (!s) return <p className="text-muted-foreground">{loading ? 'Loading dashboard…' : 'No data.'}</p>;
  const storageBytes = (s.storage ?? []).reduce((a: number, b: any) => a + Number(b.bytes), 0);
  const healthy = s.errors_24h === 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`w-5 h-5 ${healthy ? 'text-green-600' : 'text-destructive'}`} />
          <span className="font-medium">{healthy ? 'All systems normal' : `${s.errors_24h} integration error(s) in the last 24 h`}</span>
        </div>
        <Button variant="outline" size="sm" onClick={load} className="gap-2"><RefreshCw className="w-4 h-4" />Refresh</Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat icon={Users} label="Registered students" value={s.students} sub={`${s.admins} admins · ${s.developers} developers`} />
        <Stat icon={BookOpen} label="Active courses" value={s.active_courses} sub={`${s.total_courses} total`} />
        <Stat icon={GraduationCap} label="Enrollments" value={s.enrollments} sub={`${s.pending_enrollments} pending approval`} />
        <Stat icon={ClipboardList} label="Pending work" value={s.pending_exams + s.unread_inquiries + s.pending_reviews}
          sub={`${s.pending_exams} exams · ${s.unread_inquiries} inquiries · ${s.pending_reviews} reviews`} />
        <Stat icon={Database} label="Database size" value={fmtBytes(Number(s.db_size_bytes))} />
        <Stat icon={HardDrive} label="File storage used" value={fmtBytes(storageBytes)}
          sub={(s.storage ?? []).map((b: any) => `${b.bucket}: ${b.files}`).join(' · ') || 'no files'} />
        <Stat icon={Users} label="Suspended / deactivated" value={s.suspended} />
        <Stat icon={AlertTriangle} label="Errors (24 h)" value={s.errors_24h} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card><CardHeader><CardTitle className="text-base">Recent registrations</CardTitle></CardHeader><CardContent className="space-y-2">
          {(s.recent_registrations ?? []).length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
          {(s.recent_registrations ?? []).map((r: any, i: number) => (
            <div key={i} className="flex justify-between text-sm border-b border-border pb-2 last:border-0">
              <div><div className="font-medium">{r.full_name}</div><div className="text-xs text-muted-foreground">{r.email}</div></div>
              <div className="text-xs text-muted-foreground">{format(new Date(r.created_at), 'dd MMM yyyy, HH:mm')}</div>
            </div>))}
        </CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Integration events & errors</CardTitle></CardHeader><CardContent className="space-y-2">
          {(s.recent_events ?? []).length === 0 && <p className="text-sm text-muted-foreground">No events recorded.</p>}
          {(s.recent_events ?? []).map((e: any, i: number) => (
            <div key={i} className="text-sm border-b border-border pb-2 last:border-0">
              <div className="flex items-center gap-2"><Badge variant={e.level === 'error' ? 'destructive' : 'secondary'}>{e.level}</Badge><span className="font-medium">{e.source}</span>
                <span className="text-xs text-muted-foreground ml-auto">{format(new Date(e.created_at), 'dd MMM, HH:mm')}</span></div>
              <div className="text-xs text-muted-foreground mt-1 break-words">{e.message}</div>
            </div>))}
        </CardContent></Card>
      </div>
    </div>
  );
};
export default DashboardTab;
