import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import Navbar from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Loader2, BookOpen, FileText, Bell, User, Settings, 
  Download, Calendar, CheckCircle, Clock, XCircle, Music
} from 'lucide-react';
import { toast } from 'sonner';

interface Enrollment {
  id: string;
  status: string;
  enrolled_at: string;
  selected_level: number;
  course: {
    id: string;
    name: string;
    level: string;
    syllabus_url: string | null;
  };
}

interface ExamRegistration {
  id: string;
  exam_level: string;
  status: string;
  created_at: string;
  course: { name: string };
}

interface Notification {
  id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}


const Dashboard = () => {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [examRegistrations, setExamRegistrations] = useState<ExamRegistration[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [announcements] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  
  const { user, profile, isAdmin, isLoading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
      return;
    }
    if (user) {
      fetchDashboardData();
    }
  }, [user, authLoading, navigate]);

  const fetchDashboardData = async () => {
    if (!user) return;

    const { data: enrollmentsData } = await supabase
      .from('enrollments')
      .select(`id, status, enrolled_at, selected_level, course:courses (id, name, level, syllabus_url)`)
      .eq('user_id', user.id)
      .order('enrolled_at', { ascending: false });

    const { data: examsData } = await supabase
      .from('exam_registrations')
      .select(`id, exam_level, status, created_at, course:courses (name)`)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    const { data: notificationsData } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10);


    setEnrollments(enrollmentsData as unknown as Enrollment[] || []);
    setExamRegistrations(examsData as unknown as ExamRegistration[] || []);
    setNotifications(notificationsData || []);
    
    setIsLoading(false);
  };

  const markNotificationRead = async (id: string) => {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    setNotifications(notifications.map(n => n.id === id ? { ...n, is_read: true } : n));
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: JSX.Element }> = {
      approved: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
      pending: { variant: 'secondary', icon: <Clock className="w-3 h-3" /> },
      rejected: { variant: 'destructive', icon: <XCircle className="w-3 h-3" /> },
      completed: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
    };
    const config = statusConfig[status] || statusConfig.pending;
    return (
      <Badge variant={config.variant} className="gap-1">
        {config.icon}
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    );
  };

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center py-40">
          <Loader2 className="w-8 h-8 animate-spin text-accent" />
        </div>
      </div>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Music },
    { id: 'courses', label: 'My Courses', icon: BookOpen },
    { id: 'exams', label: 'Exams', icon: FileText },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-muted/30">
      <Navbar />

      <div className="pt-20">
        <div className="container mx-auto px-4 py-8">
          <div className="mb-8 animate-fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="font-display text-3xl font-bold text-foreground mb-2">
                  Welcome back, {profile?.full_name?.split(' ')[0]}!
                </h1>
                <p className="text-muted-foreground">
                  Student ID: <span className="font-mono text-foreground">{profile?.student_id}</span>
                </p>
              </div>
              {isAdmin && (
                <Link to="/admin">
                  <Button variant="outline" className="gap-2">
                    <Settings className="w-4 h-4" /> Admin Panel
                  </Button>
                </Link>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-[250px_1fr] gap-8">
            {/* Sidebar */}
            <div className="animate-fade-in animation-delay-200">
              <div className="card-musical p-4 sticky top-24">
                <nav className="space-y-1">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                        activeTab === tab.id
                          ? 'bg-accent text-accent-foreground'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      }`}
                    >
                      <tab.icon className="w-4 h-4" />
                      {tab.label}
                      {tab.id === 'notifications' && notifications.filter(n => !n.is_read).length > 0 && (
                        <span className="ml-auto bg-destructive text-destructive-foreground text-xs px-2 py-0.5 rounded-full">
                          {notifications.filter(n => !n.is_read).length}
                        </span>
                      )}
                    </button>
                  ))}
                </nav>
              </div>
            </div>

            {/* Main Content */}
            <div className="animate-fade-in animation-delay-400">
              {/* Overview Tab */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="card-musical p-6 cursor-pointer hover:ring-2 hover:ring-accent/50 transition-all" onClick={() => setActiveTab('courses')}>
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                          <BookOpen className="w-6 h-6 text-accent" />
                        </div>
                        <div>
                          <p className="text-2xl font-bold">{enrollments.length}</p>
                          <p className="text-muted-foreground text-sm">Enrolled Courses</p>
                        </div>
                      </div>
                    </div>
                    <div className="card-musical p-6 cursor-pointer hover:ring-2 hover:ring-accent/50 transition-all" onClick={() => setActiveTab('courses')}>
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-lg bg-accent/20 flex items-center justify-center">
                          <CheckCircle className="w-6 h-6 text-accent" />
                        </div>
                        <div>
                          <p className="text-2xl font-bold">
                            {enrollments.filter(e => e.status === 'approved').length}
                          </p>
                          <p className="text-muted-foreground text-sm">Approved</p>
                        </div>
                      </div>
                    </div>
                    <div className="card-musical p-6 cursor-pointer hover:ring-2 hover:ring-accent/50 transition-all" onClick={() => setActiveTab('exams')}>
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-lg bg-secondary flex items-center justify-center">
                          <FileText className="w-6 h-6 text-secondary-foreground" />
                        </div>
                        <div>
                          <p className="text-2xl font-bold">{examRegistrations.length}</p>
                          <p className="text-muted-foreground text-sm">Exam Registrations</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Recent Notifications */}
                  {notifications.filter(n => !n.is_read).length > 0 && (
                    <div className="card-musical p-6">
                      <h3 className="font-display text-lg font-semibold mb-4 flex items-center gap-2">
                        <Bell className="w-5 h-5 text-accent" />
                        New Notifications
                      </h3>
                      <div className="space-y-3">
                        {notifications.filter(n => !n.is_read).slice(0, 5).map((n) => (
                          <div key={n.id} className="p-4 bg-accent/5 border border-accent/20 rounded-lg cursor-pointer" onClick={() => markNotificationRead(n.id)}>
                            <div className="flex items-center justify-between mb-1">
                              <h4 className="font-semibold text-foreground">{n.title}</h4>
                              <span className="text-xs text-muted-foreground">
                                {new Date(n.created_at).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-sm text-muted-foreground">{n.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Actions */}
                  <div className="card-musical p-6">
                    <h3 className="font-display text-lg font-semibold mb-4">Quick Actions</h3>
                    <div className="flex flex-wrap gap-3">
                      <Link to="/courses">
                        <Button variant="outline" className="gap-2">
                          <BookOpen className="w-4 h-4" /> Browse Courses
                        </Button>
                      </Link>
                      <Link to="/exam-registration">
                        <Button className="bg-accent text-accent-foreground hover:bg-accent/90 gap-2">
                          <FileText className="w-4 h-4" /> Register for Exam
                        </Button>
                      </Link>
                    </div>
                  </div>

                  {/* Recent Activity */}
                  <div className="card-musical p-6">
                    <h3 className="font-display text-lg font-semibold mb-4">Recent Activity</h3>
                    {enrollments.length === 0 && examRegistrations.length === 0 ? (
                      <p className="text-muted-foreground text-center py-8">
                        No recent activity. Start by enrolling in a course!
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {enrollments.slice(0, 3).map((enrollment) => (
                          <div key={enrollment.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <BookOpen className="w-4 h-4 text-muted-foreground" />
                              <span className="text-sm">
                                Enrolled in {enrollment.course.name} (Level {enrollment.selected_level})
                              </span>
                            </div>
                            {getStatusBadge(enrollment.status)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Courses Tab */}
              {activeTab === 'courses' && (
                <div className="card-musical p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-display text-xl font-semibold">My Courses</h3>
                    <Link to="/courses">
                      <Button variant="outline" size="sm">Browse More</Button>
                    </Link>
                  </div>

                  {enrollments.length === 0 ? (
                    <div className="text-center py-12">
                      <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground mb-4">You haven't enrolled in any courses yet.</p>
                      <Link to="/courses">
                        <Button className="bg-accent text-accent-foreground">Explore Courses</Button>
                      </Link>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {enrollments.map((enrollment) => (
                        <div key={enrollment.id} className="flex items-center justify-between p-4 border rounded-lg">
                          <div>
                            <h4 className="font-semibold">{enrollment.course.name}</h4>
                            <p className="text-sm text-muted-foreground">
                              Level {enrollment.selected_level} • Enrolled: {new Date(enrollment.enrolled_at).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            {getStatusBadge(enrollment.status)}
                            {enrollment.course.syllabus_url && (
                              <Button variant="ghost" size="sm" className="gap-1">
                                <Download className="w-4 h-4" /> Syllabus
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Exams Tab */}
              {activeTab === 'exams' && (
                <div className="card-musical p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-display text-xl font-semibold">Exam Registrations</h3>
                    <Link to="/exam-registration">
                      <Button className="bg-accent text-accent-foreground hover:bg-accent/90" size="sm">
                        Register for Exam
                      </Button>
                    </Link>
                  </div>

                  {examRegistrations.length === 0 ? (
                    <div className="text-center py-12">
                      <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground mb-4">No exam registrations yet.</p>
                      <Link to="/exam-registration">
                        <Button className="bg-accent text-accent-foreground">Register Now</Button>
                      </Link>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {examRegistrations.map((exam) => (
                        <div key={exam.id} className="flex items-center justify-between p-4 border rounded-lg">
                          <div>
                            <h4 className="font-semibold">{exam.course.name}</h4>
                            <p className="text-sm text-muted-foreground">
                              Level: {exam.exam_level} • Registered: {new Date(exam.created_at).toLocaleDateString()}
                            </p>
                          </div>
                          {getStatusBadge(exam.status)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Notifications Tab */}
              {activeTab === 'notifications' && (
                <div className="card-musical p-6">
                  <h3 className="font-display text-xl font-semibold mb-6">Notifications</h3>

                  {notifications.length === 0 ? (
                    <div className="text-center py-12">
                      <Bell className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">No notifications yet.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {notifications.map((notification) => (
                        <div 
                          key={notification.id} 
                          className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                            notification.is_read ? 'bg-background' : 'bg-accent/5 border-accent/20'
                          }`}
                          onClick={() => markNotificationRead(notification.id)}
                        >
                          <div className="flex items-start justify-between">
                            <div>
                              <h4 className="font-semibold">{notification.title}</h4>
                              <p className="text-sm text-muted-foreground mt-1">{notification.message}</p>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {new Date(notification.created_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Profile Tab */}
              {activeTab === 'profile' && (
                <div className="card-musical p-6">
                  <h3 className="font-display text-xl font-semibold mb-6">Profile Settings</h3>

                  <div className="space-y-6">
                    <div className="flex items-center gap-6">
                      <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center">
                        <User className="w-10 h-10 text-accent" />
                      </div>
                      <div>
                        <h4 className="font-semibold text-lg">{profile?.full_name}</h4>
                        <p className="text-muted-foreground">{profile?.email}</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Student ID: {profile?.student_id}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-sm text-muted-foreground">Full Name</label>
                          <p className="font-medium">{profile?.full_name}</p>
                        </div>
                        <div>
                          <label className="text-sm text-muted-foreground">Email</label>
                          <p className="font-medium">{profile?.email}</p>
                        </div>
                        <div>
                          <label className="text-sm text-muted-foreground">Mobile</label>
                          <p className="font-medium">{profile?.mobile_number || 'Not provided'}</p>
                        </div>
                        <div>
                          <label className="text-sm text-muted-foreground">Member Since</label>
                          <p className="font-medium">
                            {profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : '-'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
