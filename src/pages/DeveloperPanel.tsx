import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { LayoutDashboard, Palette, Users, BookOpen, FileText, Settings2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import Navbar from '@/components/Navbar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import DashboardTab from '@/components/developer/DashboardTab';
import WebsiteTab from '@/components/developer/WebsiteTab';
import UsersTab from '@/components/developer/UsersTab';
import CoursesTab from '@/components/developer/CoursesTab';
import ContentTab from '@/components/developer/ContentTab';
import SystemTab from '@/components/developer/SystemTab';
import SecurityTab from '@/components/developer/SecurityTab';

// NOTE: this route check is only for friendliness. Every read/write below is checked again by the database
// (RLS policies and is_developer() inside the dev_* functions), so editing this file in the browser grants nothing.
const TABS = [
  { v: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, C: DashboardTab },
  { v: 'website', label: 'Website', icon: Palette, C: WebsiteTab },
  { v: 'users', label: 'Users', icon: Users, C: UsersTab },
  { v: 'courses', label: 'Courses', icon: BookOpen, C: CoursesTab },
  { v: 'content', label: 'Content', icon: FileText, C: ContentTab },
  { v: 'system', label: 'System', icon: Settings2, C: SystemTab },
  { v: 'security', label: 'Security', icon: ShieldCheck, C: SecurityTab },
];

const DeveloperPanel = () => {
  const { user, isDeveloper, isLoading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (isLoading) return;
    if (!user) { navigate('/auth'); return; }
    // roles load a moment after the session does; give them time before deciding
    const t = setTimeout(() => { if (!isDeveloper) { toast.error('Access denied. Developer privileges required.'); navigate('/dashboard'); } }, 1500);
    return () => clearTimeout(t);
  }, [user, isDeveloper, isLoading, navigate]);

  if (isLoading || !user || !isDeveloper) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Checking access…</div>;

  return (
    <div className="min-h-screen bg-muted/30">
      <Navbar />
      <main className="container mx-auto px-4 pt-24 pb-12">
        <div className="mb-6"><h1 className="font-display text-3xl font-bold">Developer Control Panel</h1>
          <p className="text-muted-foreground text-sm">Manage the website without touching code. All changes are saved to the database and recorded in the audit log.</p></div>
        <Tabs defaultValue="dashboard" className="space-y-6">
          <TabsList className="h-auto flex-wrap justify-start">
            {TABS.map(({ v, label, icon: I }) => <TabsTrigger key={v} value={v} className="gap-2"><I className="w-4 h-4" />{label}</TabsTrigger>)}
          </TabsList>
          {TABS.map(({ v, C }) => <TabsContent key={v} value={v} className="mt-0"><C /></TabsContent>)}
        </Tabs>
      </main>
    </div>
  );
};
export default DeveloperPanel;
