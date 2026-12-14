import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  Loader2, Users, BookOpen, FileText, MessageSquare, 
  CheckCircle, Clock, XCircle, Search,
  Menu, X, Music, LogOut, MessagesSquare, Megaphone,
  Plus, Trash2, Edit2, Save, RotateCcw, Undo2,
  Image as ImageIcon, Star, Award, Upload
} from 'lucide-react';
import { toast } from 'sonner';
import ExamDetailsDialog from '@/components/admin/ExamDetailsDialog';
import InquiryReplyDialog from '@/components/admin/InquiryReplyDialog';
import { AdminChatView } from '@/components/admin/AdminChatView';

// Types
interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  student_id: string;
  mobile_number: string | null;
  created_at: string;
}

interface Enrollment {
  id: string;
  status: string;
  enrolled_at: string;
  user_id: string;
  selected_level: number;
  profile: Profile;
  course: { name: string };
}

interface ExamRegistration {
  id: string;
  exam_level: string;
  status: string;
  created_at: string;
  user_id: string;
  aadhaar_number?: string | null;
  aadhaar_card_url?: string | null;
  passport_photo_url?: string | null;
  signature_url?: string | null;
  grade_cards_urls?: string[] | null;
  date_of_birth?: string | null;
  permanent_address?: string | null;
  emergency_contact?: string | null;
  notes?: string | null;
  profile: Profile;
  course: { name: string };
}

interface Inquiry {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  phone_number: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
  status: string | null;
  admin_reply: string | null;
  replied_at: string | null;
  reference_number: string | null;
}

interface Course {
  id: string;
  name: string;
  description: string;
  duration: string;
  fees: number;
  level: string;
  is_active: boolean;
  teacher?: string | null;
  class_timing?: string | null;
  course_history?: string | null;
}

interface Announcement {
  id: string;
  title: string;
  message: string;
  is_active: boolean;
  created_at: string;
}

interface GalleryImage {
  id: string;
  image_url: string;
  title: string | null;
  created_at: string;
}

interface Review {
  id: string;
  name: string;
  email: string;
  message: string;
  rating: number;
  status: string;
  created_at: string;
}

interface Result {
  id: string;
  user_id: string;
  course_id: string;
  level: number;
  marks: number | null;
  grade: string | null;
  result_file_url: string | null;
  created_at: string;
  profile?: Profile;
  course?: { name: string };
}

const AdminPanel = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Data states
  const [students, setStudents] = useState<Profile[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [exams, setExams] = useState<ExamRegistration[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [allReviews, setAllReviews] = useState<Review[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalCourses: 0,
    pendingEnrollments: 0,
    pendingExams: 0,
    unreadInquiries: 0,
    pendingInquiries: 0,
  });

  // Announcement form
  const [newAnnouncement, setNewAnnouncement] = useState({ title: '', message: '' });

  // Course editing/adding
  const [editingCourse, setEditingCourse] = useState<string | null>(null);
  const [addingCourse, setAddingCourse] = useState(false);
  const [courseForm, setCourseForm] = useState<Partial<Course>>({});

  // Gallery
  const [galleryTitle, setGalleryTitle] = useState('');
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Results form
  const [resultForm, setResultForm] = useState({
    user_id: '', course_id: '', level: '1', marks: '', grade: '',
  });
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [uploadingResult, setUploadingResult] = useState(false);
  const resultInputRef = useRef<HTMLInputElement>(null);

  // Undo state
  const [undoAvailable, setUndoAvailable] = useState<{ enrollments: boolean; exams: boolean; courses: boolean }>({
    enrollments: false, exams: false, courses: false,
  });

  const { user, isAdmin, isLoading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading) {
      if (!user) { navigate('/auth'); return; }
      if (!isAdmin) { toast.error('Access denied. Admin privileges required.'); navigate('/dashboard'); return; }
      fetchAllData();
      checkUndoAvailability();
    }
  }, [user, isAdmin, authLoading, navigate]);

  const checkUndoAvailability = async () => {
    const { data } = await supabase.from('deleted_records_backup').select('table_name').order('deleted_at', { ascending: false });
    if (data) {
      setUndoAvailable({
        enrollments: data.some(d => d.table_name === 'enrollments'),
        exams: data.some(d => d.table_name === 'exam_registrations'),
        courses: data.some(d => d.table_name === 'courses'),
      });
    }
  };

  const fetchAllData = async () => {
    setIsLoading(true);

    const { data: studentsData } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    const { data: enrollmentsData } = await supabase.from('enrollments').select(`id, status, enrolled_at, user_id, selected_level, course:courses (name)`).order('enrolled_at', { ascending: false });

    if (enrollmentsData) {
      const userIds = enrollmentsData.map(e => e.user_id);
      const { data: profilesData } = await supabase.from('profiles').select('*').in('user_id', userIds);
      const enrichedEnrollments = enrollmentsData.map(e => ({
        ...e,
        profile: profilesData?.find(p => p.user_id === e.user_id) || {} as Profile,
      }));
      setEnrollments(enrichedEnrollments as Enrollment[]);
    }

    const { data: examsData } = await supabase.from('exam_registrations').select(`
      id, exam_level, status, created_at, user_id, notes,
      aadhaar_number, aadhaar_card_url, passport_photo_url, 
      signature_url, grade_cards_urls, date_of_birth, 
      permanent_address, emergency_contact,
      course:courses (name)
    `).order('created_at', { ascending: false });

    if (examsData) {
      const userIds = examsData.map(e => e.user_id);
      const { data: profilesData } = await supabase.from('profiles').select('*').in('user_id', userIds);
      const enrichedExams = examsData.map(e => ({
        ...e,
        profile: profilesData?.find(p => p.user_id === e.user_id) || {} as Profile,
      }));
      setExams(enrichedExams as unknown as ExamRegistration[]);
    }

    const { data: inquiriesData } = await supabase.from('inquiries').select('*').order('created_at', { ascending: false });
    const { data: coursesData } = await supabase.from('courses').select('*').order('name');
    const { data: announcementsData } = await supabase.from('announcements').select('*').order('created_at', { ascending: false });
    const { data: galleryData } = await supabase.from('gallery_images').select('*').order('created_at', { ascending: false });
    const { data: reviewsData } = await supabase.from('reviews').select('*').order('created_at', { ascending: false });
    
    // Fetch results with profiles and courses
    const { data: resultsData } = await supabase.from('results').select('*, course:courses(name)').order('created_at', { ascending: false });
    if (resultsData) {
      const rUserIds = resultsData.map(r => r.user_id);
      const { data: rProfiles } = await supabase.from('profiles').select('*').in('user_id', rUserIds);
      const enrichedResults = resultsData.map(r => ({
        ...r,
        profile: rProfiles?.find(p => p.user_id === r.user_id) || {} as Profile,
      }));
      setResults(enrichedResults as unknown as Result[]);
    }

    setStudents(studentsData || []);
    setInquiries(inquiriesData || []);
    setCourses(coursesData || []);
    setAnnouncements((announcementsData as Announcement[]) || []);
    setGalleryImages((galleryData as GalleryImage[]) || []);
    setAllReviews((reviewsData as Review[]) || []);

    setStats({
      totalStudents: studentsData?.length || 0,
      totalCourses: coursesData?.length || 0,
      pendingEnrollments: enrollmentsData?.filter(e => e.status === 'pending').length || 0,
      pendingExams: examsData?.filter(e => e.status === 'pending').length || 0,
      unreadInquiries: inquiriesData?.filter(i => !i.is_read).length || 0,
      pendingInquiries: inquiriesData?.filter(i => i.status === 'pending' || !i.status).length || 0,
    });

    setIsLoading(false);
  };

  const updateEnrollmentStatus = async (id: string, status: 'pending' | 'approved' | 'rejected') => {
    const { error } = await supabase.from('enrollments').update({ status, approved_at: status === 'approved' ? new Date().toISOString() : null }).eq('id', id);
    if (error) { toast.error('Failed to update enrollment'); } else { toast.success(`Enrollment ${status}`); fetchAllData(); }
  };

  const updateExamStatus = async (id: string, status: 'pending' | 'approved' | 'rejected' | 'completed') => {
    const { error } = await supabase.from('exam_registrations').update({ status }).eq('id', id);
    if (error) { toast.error('Failed to update exam registration'); } else { toast.success(`Exam registration ${status}`); fetchAllData(); }
  };

  const markInquiryRead = async (id: string) => {
    await supabase.from('inquiries').update({ is_read: true }).eq('id', id);
    setInquiries(inquiries.map(i => i.id === id ? { ...i, is_read: true } : i));
  };

  const createAnnouncement = async () => {
    if (!newAnnouncement.title || !newAnnouncement.message) { toast.error('Please fill in title and message'); return; }
    const { error } = await supabase.from('announcements').insert({
      title: newAnnouncement.title,
      message: newAnnouncement.message,
      created_by: user?.id as string,
    });
    if (error) {
      console.error('Announcement error:', error);
      toast.error('Failed to create announcement');
      return;
    }
    toast.success('Announcement created!');
    const savedTitle = newAnnouncement.title;
    const savedMessage = newAnnouncement.message;
    setNewAnnouncement({ title: '', message: '' });

    // Create notifications for all students
    try {
      const { data: allProfiles } = await supabase.from('profiles').select('user_id');
      if (allProfiles && allProfiles.length > 0) {
        const notifications = allProfiles.map(p => ({
          user_id: p.user_id,
          title: `📢 ${savedTitle}`,
          message: savedMessage,
        }));
        await supabase.from('notifications').insert(notifications);
      }
    } catch (e) {
      console.error('Notification creation error:', e);
    }

    // Send email notification
    try {
      await supabase.functions.invoke('send-announcement-email', {
        body: { title: savedTitle, message: savedMessage },
      });
    } catch (e) {
      console.error('Email notification error:', e);
    }

    fetchAllData();
  };

  const deleteAnnouncement = async (id: string) => {
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) { toast.error('Failed to delete announcement'); } else { toast.success('Announcement deleted'); fetchAllData(); }
  };

  const toggleAnnouncementActive = async (id: string, isActive: boolean) => {
    await supabase.from('announcements').update({ is_active: !isActive }).eq('id', id);
    fetchAllData();
  };

  // Backup before reset
  const backupAndReset = async (tableName: string, label: string) => {
    if (!confirm(`Are you sure you want to reset all ${label}? You can undo this action.`)) return;

    // Fetch current data
    const { data: currentData, error: fetchError } = await supabase.from(tableName as any).select('*');
    if (fetchError || !currentData || currentData.length === 0) {
      toast.error(`No ${label} to reset`);
      return;
    }

    // Save backup
    const { error: backupError } = await supabase.from('deleted_records_backup').insert({
      table_name: tableName,
      deleted_data: currentData,
      deleted_by: user?.id,
    });
    if (backupError) {
      toast.error('Failed to create backup');
      return;
    }

    // Delete all records
    const { error: deleteError } = await supabase.from(tableName as any).delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (deleteError) {
      toast.error(`Failed to reset ${label}`);
    } else {
      toast.success(`All ${label} have been reset. You can undo this action.`);
      checkUndoAvailability();
      fetchAllData();
    }
  };

  const undoReset = async (tableName: string, label: string) => {
    // Get the latest backup for this table
    const { data: backups } = await supabase
      .from('deleted_records_backup')
      .select('*')
      .eq('table_name', tableName)
      .order('deleted_at', { ascending: false })
      .limit(1);

    if (!backups || backups.length === 0) {
      toast.error('No backup found to restore');
      return;
    }

    const backup = backups[0];
    const records = backup.deleted_data as any[];

    // Re-insert records
    const { error: insertError } = await supabase.from(tableName as any).insert(records);
    if (insertError) {
      console.error('Undo error:', insertError);
      toast.error(`Failed to restore ${label}. Some records may conflict.`);
      return;
    }

    // Remove the backup entry
    await supabase.from('deleted_records_backup').delete().eq('id', backup.id);
    toast.success(`${label} restored successfully!`);
    checkUndoAvailability();
    fetchAllData();
  };

  // Course CRUD
  const startAddCourse = () => {
    setAddingCourse(true);
    setEditingCourse(null);
    setCourseForm({ name: '', description: '', duration: '', fees: 0, teacher: '', class_timing: '', course_history: '', level: 'beginner' });
  };

  const startEditCourse = (course: Course) => {
    setEditingCourse(course.id);
    setAddingCourse(false);
    setCourseForm({
      name: course.name,
      description: course.description,
      duration: course.duration,
      fees: course.fees,
      teacher: course.teacher || '',
      class_timing: course.class_timing || '',
      course_history: course.course_history || '',
    });
  };

  const saveCourse = async () => {
    if (!courseForm.name) { toast.error('Course name is required'); return; }

    if (addingCourse) {
      const { error } = await supabase.from('courses').insert({
        name: courseForm.name!,
        description: courseForm.description || null,
        duration: courseForm.duration || null,
        fees: courseForm.fees || null,
        teacher: courseForm.teacher || null,
        class_timing: courseForm.class_timing || null,
        course_history: courseForm.course_history || null,
        level: (courseForm.level as 'beginner' | 'intermediate' | 'advanced') || 'beginner',
      });
      if (error) { toast.error('Failed to add course'); } else { toast.success('Course added!'); setAddingCourse(false); fetchAllData(); }
    } else if (editingCourse) {
      const { error } = await supabase.from('courses').update({
        name: courseForm.name,
        description: courseForm.description || null,
        duration: courseForm.duration || null,
        fees: courseForm.fees || null,
        teacher: courseForm.teacher || null,
        class_timing: courseForm.class_timing || null,
        course_history: courseForm.course_history || null,
      }).eq('id', editingCourse);
      if (error) { toast.error('Failed to update course'); } else { toast.success('Course updated!'); setEditingCourse(null); fetchAllData(); }
    }
  };

  const deleteCourse = async (id: string) => {
    if (!confirm('Are you sure you want to delete this course? This action is permanent.')) return;
    const { error } = await supabase.from('courses').delete().eq('id', id);
    if (error) { 
      console.error('Delete course error:', error);
      toast.error('Failed to delete course. Please try again.'); 
    } else { 
      toast.success('Course deleted successfully.'); 
      fetchAllData(); 
    }
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, { variant: 'default' | 'secondary' | 'destructive'; icon: JSX.Element }> = {
      approved: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
      pending: { variant: 'secondary', icon: <Clock className="w-3 h-3" /> },
      rejected: { variant: 'destructive', icon: <XCircle className="w-3 h-3" /> },
      completed: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
      replied: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
      closed: { variant: 'secondary', icon: <XCircle className="w-3 h-3" /> },
    };
    const c = config[status] || config.pending;
    return <Badge variant={c.variant} className="gap-1">{c.icon}{status}</Badge>;
  };

  const getInquiryStatusBadge = (inquiry: Inquiry) => getStatusBadge(inquiry.status || 'pending');

  // Gallery handlers
  const handleGalleryUpload = async () => {
    if (!galleryFile) { toast.error('Please select an image'); return; }
    setUploadingGallery(true);
    const ext = galleryFile.name.split('.').pop();
    const fileName = `${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('gallery').upload(fileName, galleryFile);
    if (uploadError) { toast.error('Failed to upload image'); setUploadingGallery(false); return; }
    const { data: urlData } = supabase.storage.from('gallery').getPublicUrl(fileName);
    const { error } = await supabase.from('gallery_images').insert({
      image_url: urlData.publicUrl,
      title: galleryTitle || null,
      uploaded_by: user?.id,
    });
    if (error) { toast.error('Failed to save image'); } else {
      toast.success('Image uploaded!');
      setGalleryFile(null);
      setGalleryTitle('');
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      fetchAllData();
    }
    setUploadingGallery(false);
  };

  const deleteGalleryImage = async (id: string) => {
    if (!confirm('Delete this image?')) return;
    const { error } = await supabase.from('gallery_images').delete().eq('id', id);
    if (error) { toast.error('Failed to delete image'); } else { toast.success('Image deleted'); fetchAllData(); }
  };

  // Review handlers
  const approveReview = async (id: string) => {
    const { error } = await supabase.from('reviews').update({ status: 'approved' }).eq('id', id);
    if (error) { toast.error('Failed to approve review'); } else { toast.success('Review approved'); fetchAllData(); }
  };

  const deleteReview = async (id: string) => {
    if (!confirm('Delete this review?')) return;
    const { error } = await supabase.from('reviews').delete().eq('id', id);
    if (error) { toast.error('Failed to delete review'); } else { toast.success('Review deleted'); fetchAllData(); }
  };

  // Results handlers
  const handleResultUpload = async () => {
    if (!resultForm.user_id || !resultForm.course_id) {
      toast.error('Please select a student and course');
      return;
    }
    setUploadingResult(true);
    let fileUrl: string | null = null;
    if (resultFile) {
      const ext = resultFile.name.split('.').pop();
      const fileName = `${resultForm.user_id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('results').upload(fileName, resultFile);
      if (uploadError) { toast.error('Failed to upload result file'); setUploadingResult(false); return; }
      fileUrl = fileName;
    }
    const { error } = await supabase.from('results').insert({
      user_id: resultForm.user_id,
      course_id: resultForm.course_id,
      level: parseInt(resultForm.level),
      marks: resultForm.marks ? parseFloat(resultForm.marks) : null,
      grade: resultForm.grade || null,
      result_file_url: fileUrl,
    });
    if (error) { toast.error('Failed to save result'); } else {
      toast.success('Result uploaded successfully!');
      setResultForm({ user_id: '', course_id: '', level: '1', marks: '', grade: '' });
      setResultFile(null);
      if (resultInputRef.current) resultInputRef.current.value = '';
      fetchAllData();
    }
    setUploadingResult(false);
  };

  const deleteResult = async (id: string) => {
    if (!confirm('Delete this result?')) return;
    const { error } = await supabase.from('results').delete().eq('id', id);
    if (error) { toast.error('Failed to delete result'); } else { toast.success('Result deleted'); fetchAllData(); }
  };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: Music },
    { id: 'students', label: 'Students', icon: Users },
    { id: 'courses', label: 'Courses', icon: BookOpen },
    { id: 'enrollments', label: 'Enrollments', icon: Users, badge: stats.pendingEnrollments },
    { id: 'exams', label: 'Exam Registrations', icon: FileText, badge: stats.pendingExams },
    { id: 'inquiries', label: 'Inquiries', icon: MessageSquare, badge: stats.pendingInquiries },
    { id: 'gallery', label: 'Gallery', icon: ImageIcon },
    { id: 'reviews', label: 'Reviews', icon: Star },
    { id: 'results', label: 'Results', icon: Award },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'chatbot', label: 'Chatbot History', icon: MessagesSquare },
  ];

  const filteredStudents = students.filter(s => 
    s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.student_id?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen bg-muted/30 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-accent" />
      </div>
    );
  }

  const renderCourseForm = () => (
    <div className="space-y-4 border rounded-lg p-4 bg-muted/20">
      <div className="flex items-center justify-between mb-2">
        <h4 className="font-semibold text-lg">{addingCourse ? 'Add New Course' : `Edit: ${courseForm.name}`}</h4>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => { setEditingCourse(null); setAddingCourse(false); }}>Cancel</Button>
          <Button size="sm" className="bg-accent text-accent-foreground gap-1" onClick={saveCourse}><Save className="w-4 h-4" /> Save</Button>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Course Name *</Label>
          <Input value={courseForm.name || ''} onChange={(e) => setCourseForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Tabla" />
        </div>
        <div className="space-y-2">
          <Label>Instructor Name</Label>
          <Input placeholder="Assign teacher..." value={courseForm.teacher || ''} onChange={(e) => setCourseForm(p => ({ ...p, teacher: e.target.value }))} />
        </div>
        <div className="space-y-2">
          <Label>Monthly Fees ($)</Label>
          <Input type="number" value={courseForm.fees || ''} onChange={(e) => setCourseForm(p => ({ ...p, fees: Number(e.target.value) }))} placeholder="e.g. 600" />
        </div>
        <div className="space-y-2">
          <Label>Duration</Label>
          <Input value={courseForm.duration || ''} onChange={(e) => setCourseForm(p => ({ ...p, duration: e.target.value }))} placeholder="e.g. 6 months" />
        </div>
        <div className="space-y-2">
          <Label>Class Timing</Label>
          <Input placeholder="e.g. Mon-Fri 4PM-6PM" value={courseForm.class_timing || ''} onChange={(e) => setCourseForm(p => ({ ...p, class_timing: e.target.value }))} />
        </div>
        <div className="space-y-2">
          <Label>Description</Label>
          <Textarea value={courseForm.description || ''} onChange={(e) => setCourseForm(p => ({ ...p, description: e.target.value }))} rows={3} />
        </div>
        <div className="space-y-2">
          <Label>Course History / Info</Label>
          <Textarea value={courseForm.course_history || ''} onChange={(e) => setCourseForm(p => ({ ...p, course_history: e.target.value }))} rows={3} />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-muted/30 flex">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 bg-primary text-primary-foreground transition-all duration-300 ${sidebarOpen ? 'w-64' : 'w-0 -translate-x-full md:translate-x-0 md:w-16'}`}>
        <div className="flex flex-col h-full">
          <div className="p-4 border-b border-primary-foreground/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center flex-shrink-0">
                <Music className="w-5 h-5 text-accent-foreground" />
              </div>
              {sidebarOpen && <span className="font-display text-lg font-bold">Admin Panel</span>}
            </div>
          </div>

          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === tab.id ? 'bg-accent text-accent-foreground' : 'text-primary-foreground/70 hover:bg-primary-foreground/10 hover:text-primary-foreground'
                }`}
              >
                <tab.icon className="w-5 h-5 flex-shrink-0" />
                {sidebarOpen && (
                  <>
                    <span>{tab.label}</span>
                    {tab.badge && tab.badge > 0 && (
                      <span className="ml-auto bg-destructive text-destructive-foreground text-xs px-2 py-0.5 rounded-full">{tab.badge}</span>
                    )}
                  </>
                )}
              </button>
            ))}
          </nav>

          <div className="p-4 border-t border-primary-foreground/10">
            <button onClick={() => navigate('/dashboard')} className="w-full flex items-center gap-3 px-3 py-2 text-sm text-primary-foreground/70 hover:text-primary-foreground transition-colors">
              <Users className="w-5 h-5" />{sidebarOpen && <span>Student View</span>}
            </button>
            <button onClick={signOut} className="w-full flex items-center gap-3 px-3 py-2 text-sm text-primary-foreground/70 hover:text-primary-foreground transition-colors">
              <LogOut className="w-5 h-5" />{sidebarOpen && <span>Logout</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`flex-1 transition-all duration-300 ${sidebarOpen ? 'ml-64' : 'ml-0 md:ml-16'}`}>
        <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-sm border-b border-border px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-lg hover:bg-muted transition-colors">
                {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
              <h1 className="font-display text-xl font-semibold capitalize">{activeTab}</h1>
            </div>
          </div>
        </header>

        <div className="p-6">
          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6 animate-fade-in">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Students', value: stats.totalStudents, icon: Users, tab: 'students', color: 'bg-accent/10 text-accent' },
                  { label: 'Courses', value: stats.totalCourses, icon: BookOpen, tab: 'courses', color: 'bg-accent/10 text-accent' },
                  { label: 'Pending Enrollments', value: stats.pendingEnrollments, icon: Clock, tab: 'enrollments', color: 'bg-secondary text-secondary-foreground' },
                  { label: 'Pending Exams', value: stats.pendingExams, icon: FileText, tab: 'exams', color: 'bg-secondary text-secondary-foreground' },
                  { label: 'Pending Inquiries', value: stats.pendingInquiries, icon: MessageSquare, tab: 'inquiries', color: 'bg-destructive/10 text-destructive' },
                ].map((card) => (
                  <div key={card.tab} className="card-musical p-5 cursor-pointer hover:ring-2 hover:ring-accent/50 transition-all" onClick={() => setActiveTab(card.tab)}>
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${card.color}`}>
                        <card.icon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold">{card.value}</p>
                        <p className="text-muted-foreground text-sm">{card.label}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="card-musical p-6">
                  <h3 className="font-display text-lg font-semibold mb-4">Pending Enrollments</h3>
                  {enrollments.filter(e => e.status === 'pending').slice(0, 5).length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">No pending enrollments</p>
                  ) : (
                    <div className="space-y-3">
                      {enrollments.filter(e => e.status === 'pending').slice(0, 5).map((e) => (
                        <div key={e.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                          <div>
                            <p className="font-medium">{e.profile?.full_name}</p>
                            <p className="text-sm text-muted-foreground">{e.course?.name} • Level {e.selected_level}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" onClick={() => updateEnrollmentStatus(e.id, 'rejected')}><XCircle className="w-4 h-4" /></Button>
                            <Button size="sm" className="bg-accent text-accent-foreground" onClick={() => updateEnrollmentStatus(e.id, 'approved')}><CheckCircle className="w-4 h-4" /></Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card-musical p-6">
                  <h3 className="font-display text-lg font-semibold mb-4">Recent Inquiries</h3>
                  {inquiries.slice(0, 5).length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">No inquiries</p>
                  ) : (
                    <div className="space-y-3">
                      {inquiries.slice(0, 5).map((i) => (
                        <div key={i.id} className={`p-3 rounded-lg cursor-pointer ${i.is_read ? 'bg-muted/30' : 'bg-accent/5 border border-accent/20'}`} onClick={() => markInquiryRead(i.id)}>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <p className="font-medium">{i.name}</p>
                              {getInquiryStatusBadge(i)}
                            </div>
                            <span className="text-xs text-muted-foreground">{new Date(i.created_at).toLocaleDateString()}</span>
                          </div>
                          <p className="text-sm text-muted-foreground truncate">{i.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Students Tab */}
          {activeTab === 'students' && (
            <div className="card-musical p-6 animate-fade-in">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-display text-xl font-semibold">All Students</h3>
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search students..." className="pl-10" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-medium">Student ID</th>
                      <th className="text-left py-3 px-4 font-medium">Name</th>
                      <th className="text-left py-3 px-4 font-medium">Email</th>
                      <th className="text-left py-3 px-4 font-medium">Mobile</th>
                      <th className="text-left py-3 px-4 font-medium">Enrolled Course</th>
                      <th className="text-left py-3 px-4 font-medium">Level</th>
                      <th className="text-left py-3 px-4 font-medium">Status</th>
                      <th className="text-left py-3 px-4 font-medium">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((student) => {
                      const studentEnrollments = enrollments.filter(e => e.profile && e.profile.id === student.id);
                      if (studentEnrollments.length === 0) {
                        return (
                          <tr key={student.id} className="border-b hover:bg-muted/50">
                            <td className="py-3 px-4 font-mono text-sm">{student.student_id}</td>
                            <td className="py-3 px-4">{student.full_name}</td>
                            <td className="py-3 px-4 text-muted-foreground">{student.email}</td>
                            <td className="py-3 px-4">{student.mobile_number || '-'}</td>
                            <td className="py-3 px-4 text-muted-foreground">-</td>
                            <td className="py-3 px-4">-</td>
                            <td className="py-3 px-4">-</td>
                            <td className="py-3 px-4 text-muted-foreground">{new Date(student.created_at).toLocaleDateString()}</td>
                          </tr>
                        );
                      }
                      return studentEnrollments.map((enrollment, idx) => (
                        <tr key={`${student.id}-${enrollment.id}`} className="border-b hover:bg-muted/50">
                          {idx === 0 && (
                            <>
                              <td className="py-3 px-4 font-mono text-sm" rowSpan={studentEnrollments.length}>{student.student_id}</td>
                              <td className="py-3 px-4" rowSpan={studentEnrollments.length}>{student.full_name}</td>
                              <td className="py-3 px-4 text-muted-foreground" rowSpan={studentEnrollments.length}>{student.email}</td>
                              <td className="py-3 px-4" rowSpan={studentEnrollments.length}>{student.mobile_number || '-'}</td>
                            </>
                          )}
                          <td className="py-3 px-4">{enrollment.course?.name || '-'}</td>
                          <td className="py-3 px-4">Level {enrollment.selected_level}</td>
                          <td className="py-3 px-4">{getStatusBadge(enrollment.status)}</td>
                          {idx === 0 && (
                            <td className="py-3 px-4 text-muted-foreground" rowSpan={studentEnrollments.length}>
                              {new Date(student.created_at).toLocaleDateString()}
                            </td>
                          )}
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Courses Tab */}
          {activeTab === 'courses' && (
            <div className="card-musical p-6 animate-fade-in">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-display text-xl font-semibold">Manage Courses</h3>
                <div className="flex gap-2">
                  {undoAvailable.courses && (
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => undoReset('courses', 'Courses')}>
                      <Undo2 className="w-4 h-4" /> Undo Reset
                    </Button>
                  )}
                  <Button size="sm" variant="destructive" className="gap-1" onClick={() => backupAndReset('courses', 'courses')}>
                    <RotateCcw className="w-4 h-4" /> Reset All
                  </Button>
                  <Button size="sm" className="bg-accent text-accent-foreground gap-1" onClick={startAddCourse}>
                    <Plus className="w-4 h-4" /> Add Course
                  </Button>
                </div>
              </div>

              {(addingCourse || editingCourse) && renderCourseForm()}

              <div className="space-y-4 mt-4">
                {courses.map((course) => (
                  <div key={course.id} className="border rounded-lg p-4">
                    {editingCourse === course.id ? null : (
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-semibold">{course.name}</h4>
                          <p className="text-sm text-muted-foreground">
                            {course.duration && `${course.duration} • `}${course.fees?.toLocaleString() || '0'}/month
                            {course.teacher && ` • Instructor: ${course.teacher}`}
                            {course.class_timing && ` • ${course.class_timing}`}
                          </p>
                          {course.description && <p className="text-xs text-muted-foreground mt-1">{course.description}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={course.is_active ? 'default' : 'secondary'}>{course.is_active ? 'Active' : 'Inactive'}</Badge>
                          <Button size="sm" variant="outline" className="gap-1" onClick={() => startEditCourse(course)}>
                            <Edit2 className="w-4 h-4" /> Edit
                          </Button>
                          <Button size="sm" variant="destructive" className="gap-1" onClick={() => deleteCourse(course.id)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Enrollments Tab */}
          {activeTab === 'enrollments' && (
            <div className="card-musical p-6 animate-fade-in">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-display text-xl font-semibold">Enrollment Requests</h3>
                <div className="flex gap-2">
                  {undoAvailable.enrollments && (
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => undoReset('enrollments', 'Enrollments')}>
                      <Undo2 className="w-4 h-4" /> Undo Reset
                    </Button>
                  )}
                  <Button variant="destructive" size="sm" className="gap-1" onClick={() => backupAndReset('enrollments', 'enrollments')}>
                    <RotateCcw className="w-4 h-4" /> Reset All Enrollments
                  </Button>
                </div>
              </div>
              <div className="space-y-4">
                {enrollments.map((e) => (
                  <div key={e.id} className="flex items-center justify-between p-4 border rounded-lg">
                    <div>
                      <p className="font-medium">{e.profile?.full_name || 'Unknown'}</p>
                      <p className="text-sm text-muted-foreground">
                        {e.course?.name} • Level {e.selected_level} • {e.profile?.email}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Applied: {new Date(e.enrolled_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {getStatusBadge(e.status)}
                      <div className="flex gap-1 ml-2">
                        {e.status !== 'pending' && (
                          <Button size="sm" variant="outline" onClick={() => updateEnrollmentStatus(e.id, 'pending')}>
                            <Clock className="w-4 h-4" />
                          </Button>
                        )}
                        {e.status !== 'approved' && (
                          <Button size="sm" className="bg-accent text-accent-foreground" onClick={() => updateEnrollmentStatus(e.id, 'approved')}>
                            <CheckCircle className="w-4 h-4" />
                          </Button>
                        )}
                        {e.status !== 'rejected' && (
                          <Button size="sm" variant="destructive" onClick={() => updateEnrollmentStatus(e.id, 'rejected')}>
                            <XCircle className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Exams Tab */}
          {activeTab === 'exams' && (
            <div className="card-musical p-6 animate-fade-in">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-display text-xl font-semibold">Exam Registrations</h3>
                <div className="flex gap-2">
                  {undoAvailable.exams && (
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => undoReset('exam_registrations', 'Exam Registrations')}>
                      <Undo2 className="w-4 h-4" /> Undo Reset
                    </Button>
                  )}
                  <Button variant="destructive" size="sm" className="gap-1" onClick={() => backupAndReset('exam_registrations', 'exam registrations')}>
                    <RotateCcw className="w-4 h-4" /> Reset All Exams
                  </Button>
                </div>
              </div>
              <div className="space-y-4">
                {exams.map((e) => (
                  <div key={e.id} className="flex items-center justify-between p-4 border rounded-lg">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <p className="font-medium">{e.profile?.full_name || 'Unknown'}</p>
                        {e.aadhaar_card_url && <Badge variant="outline" className="text-xs">Documents Uploaded</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground">{e.course?.name} • Level: {e.exam_level}</p>
                      <p className="text-xs text-muted-foreground">Registered: {new Date(e.created_at).toLocaleDateString()}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <ExamDetailsDialog exam={e} />
                      {getStatusBadge(e.status)}
                      <div className="flex gap-1">
                        {e.status !== 'approved' && (
                          <Button size="sm" className="bg-accent text-accent-foreground" onClick={() => updateExamStatus(e.id, 'approved')}>Approve</Button>
                        )}
                        {e.status !== 'rejected' && (
                          <Button size="sm" variant="outline" onClick={() => updateExamStatus(e.id, 'rejected')}>Reject</Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Inquiries Tab */}
          {activeTab === 'inquiries' && (
            <div className="card-musical p-6 animate-fade-in">
              <h3 className="font-display text-xl font-semibold mb-6">Inquiries Management</h3>
              <div className="space-y-4">
                {inquiries.map((i) => (
                  <div key={i.id} className={`p-4 border rounded-lg ${!i.is_read ? 'bg-accent/5 border-accent/20' : ''}`}>
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="font-medium">{i.name}</p>
                          {i.reference_number && <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">{i.reference_number}</span>}
                          {getInquiryStatusBadge(i)}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {i.email}{i.phone_number && ` • ${i.phone_number}`}{i.mobile && ` • ${i.mobile}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{new Date(i.created_at).toLocaleDateString()}</span>
                        {!i.is_read && <Button size="sm" variant="outline" onClick={() => markInquiryRead(i.id)}>Mark Read</Button>}
                      </div>
                    </div>
                    <p className="text-sm mb-3">{i.message}</p>
                    {i.admin_reply && (
                      <div className="bg-muted/50 p-3 rounded-lg mb-3">
                        <p className="text-xs text-muted-foreground mb-1">Admin Reply ({i.replied_at ? new Date(i.replied_at).toLocaleDateString() : 'N/A'})</p>
                        <p className="text-sm">{i.admin_reply}</p>
                      </div>
                    )}
                    <div className="flex justify-end">
                      <InquiryReplyDialog inquiry={i} onSuccess={fetchAllData} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Announcements Tab */}
          {activeTab === 'announcements' && (
            <div className="space-y-6 animate-fade-in">
              <div className="card-musical p-6">
                <h3 className="font-display text-xl font-semibold mb-4">Create Announcement</h3>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Title</Label>
                    <Input placeholder="Announcement title..." value={newAnnouncement.title} onChange={(e) => setNewAnnouncement(prev => ({ ...prev, title: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>Message</Label>
                    <Textarea placeholder="Announcement message..." value={newAnnouncement.message} onChange={(e) => setNewAnnouncement(prev => ({ ...prev, message: e.target.value }))} rows={3} />
                  </div>
                  <Button className="bg-accent text-accent-foreground hover:bg-accent/90 gap-2" onClick={createAnnouncement}>
                    <Plus className="w-4 h-4" /> Post Announcement
                  </Button>
                </div>
              </div>

              <div className="card-musical p-6">
                <h3 className="font-display text-xl font-semibold mb-4">All Announcements</h3>
                {announcements.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No announcements yet.</p>
                ) : (
                  <div className="space-y-4">
                    {announcements.map((a) => (
                      <div key={a.id} className="p-4 border rounded-lg">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <h4 className="font-semibold">{a.title}</h4>
                              <Badge variant={a.is_active ? 'default' : 'secondary'}>{a.is_active ? 'Active' : 'Hidden'}</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">{a.message}</p>
                            <p className="text-xs text-muted-foreground mt-2">{new Date(a.created_at).toLocaleDateString()}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" onClick={() => toggleAnnouncementActive(a.id, a.is_active)}>{a.is_active ? 'Hide' : 'Show'}</Button>
                            <Button size="sm" variant="destructive" onClick={() => deleteAnnouncement(a.id)}><Trash2 className="w-4 h-4" /></Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Gallery Tab */}
          {activeTab === 'gallery' && (
            <div className="space-y-6 animate-fade-in">
              <div className="card-musical p-6">
                <h3 className="font-display text-xl font-semibold mb-4">Upload Image</h3>
                <div className="grid md:grid-cols-3 gap-4 items-end">
                  <div className="space-y-2">
                    <Label>Title (Optional)</Label>
                    <Input value={galleryTitle} onChange={(e) => setGalleryTitle(e.target.value)} placeholder="Image title" />
                  </div>
                  <div className="space-y-2">
                    <Label>Image File</Label>
                    <input ref={galleryInputRef} type="file" accept="image/*" onChange={(e) => setGalleryFile(e.target.files?.[0] || null)} className="text-sm" />
                  </div>
                  <Button className="bg-accent text-accent-foreground gap-1" onClick={handleGalleryUpload} disabled={uploadingGallery}>
                    {uploadingGallery ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Upload
                  </Button>
                </div>
              </div>
              <div className="card-musical p-6">
                <h3 className="font-display text-xl font-semibold mb-4">All Images ({galleryImages.length})</h3>
                {galleryImages.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No images uploaded yet.</p>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {galleryImages.map((img) => (
                      <div key={img.id} className="relative group border rounded-lg overflow-hidden">
                        <img src={img.image_url} alt={img.title || ''} className="w-full aspect-square object-cover" />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Button size="sm" variant="destructive" onClick={() => deleteGalleryImage(img.id)}><Trash2 className="w-4 h-4" /></Button>
                        </div>
                        {img.title && <p className="text-xs p-2 truncate">{img.title}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Reviews Tab */}
          {activeTab === 'reviews' && (
            <div className="card-musical p-6 animate-fade-in">
              <h3 className="font-display text-xl font-semibold mb-6">Manage Reviews ({allReviews.length})</h3>
              {allReviews.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">No reviews yet.</p>
              ) : (
                <div className="space-y-4">
                  {allReviews.map((r) => (
                    <div key={r.id} className="p-4 border rounded-lg">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <p className="font-medium">{r.name}</p>
                            <Badge variant={r.status === 'approved' ? 'default' : 'secondary'}>{r.status}</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">{r.email}</p>
                          <div className="flex gap-0.5 my-1">
                            {[...Array(5)].map((_, i) => (
                              <Star key={i} className={`w-3 h-3 ${i < r.rating ? 'fill-accent text-accent' : 'text-muted'}`} />
                            ))}
                          </div>
                          <p className="text-sm mt-1">{r.message}</p>
                          <p className="text-xs text-muted-foreground mt-1">{new Date(r.created_at).toLocaleDateString()}</p>
                        </div>
                        <div className="flex gap-2">
                          {r.status !== 'approved' && (
                            <Button size="sm" className="bg-accent text-accent-foreground" onClick={() => approveReview(r.id)}>Approve</Button>
                          )}
                          <Button size="sm" variant="destructive" onClick={() => deleteReview(r.id)}><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Results Tab */}
          {activeTab === 'results' && (
            <div className="space-y-6 animate-fade-in">
              <div className="card-musical p-6">
                <h3 className="font-display text-xl font-semibold mb-4">Upload Result</h3>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Student</Label>
                    <Select value={resultForm.user_id} onValueChange={(v) => setResultForm(p => ({ ...p, user_id: v }))}>
                      <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
                      <SelectContent>
                        {students.map(s => (
                          <SelectItem key={s.id} value={s.user_id || s.id}>{s.full_name} ({s.email})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Course</Label>
                    <Select value={resultForm.course_id} onValueChange={(v) => setResultForm(p => ({ ...p, course_id: v }))}>
                      <SelectTrigger><SelectValue placeholder="Select course" /></SelectTrigger>
                      <SelectContent>
                        {courses.map(c => (
                          <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Level</Label>
                    <Select value={resultForm.level} onValueChange={(v) => setResultForm(p => ({ ...p, level: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {[1,2,3,4,5,6,7].map(l => (
                          <SelectItem key={l} value={String(l)}>Level {l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Marks</Label>
                    <Input type="number" value={resultForm.marks} onChange={(e) => setResultForm(p => ({ ...p, marks: e.target.value }))} placeholder="e.g. 85" />
                  </div>
                  <div className="space-y-2">
                    <Label>Grade</Label>
                    <Input value={resultForm.grade} onChange={(e) => setResultForm(p => ({ ...p, grade: e.target.value }))} placeholder="e.g. A+" />
                  </div>
                  <div className="space-y-2">
                    <Label>Result File (PDF/Image)</Label>
                    <input ref={resultInputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setResultFile(e.target.files?.[0] || null)} className="text-sm" />
                  </div>
                </div>
                <Button className="mt-4 bg-accent text-accent-foreground gap-1" onClick={handleResultUpload} disabled={uploadingResult}>
                  {uploadingResult ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Upload Result
                </Button>
              </div>

              <div className="card-musical p-6">
                <h3 className="font-display text-xl font-semibold mb-4">All Results ({results.length})</h3>
                {results.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No results uploaded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {results.map((r) => (
                      <div key={r.id} className="flex items-center justify-between p-4 border rounded-lg">
                        <div>
                          <p className="font-medium">{r.profile?.full_name || 'Unknown'}</p>
                          <p className="text-sm text-muted-foreground">
                            {r.course?.name} • Level {r.level}
                            {r.marks != null && ` • Marks: ${r.marks}`}
                            {r.grade && ` • Grade: ${r.grade}`}
                          </p>
                          <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</p>
                        </div>
                        <Button size="sm" variant="destructive" onClick={() => deleteResult(r.id)}><Trash2 className="w-4 h-4" /></Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Chatbot History Tab */}
          {activeTab === 'chatbot' && (
            <div className="animate-fade-in">
              <AdminChatView />
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminPanel;
