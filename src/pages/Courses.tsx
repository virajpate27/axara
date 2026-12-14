import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import CourseCard from '@/components/CourseCard';
import LevelSelectionDialog from '@/components/LevelSelectionDialog';
import { Loader2, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

interface Course {
  id: string;
  name: string;
  description: string;
  duration: string;
  fees: number;
  level: 'beginner' | 'intermediate' | 'advanced';
  image_url: string | null;
}

interface Enrollment {
  course_id: string;
  status: 'pending' | 'approved' | 'rejected';
  selected_level: number;
}

const Courses = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [levelDialog, setLevelDialog] = useState<{ courseId: string; courseName: string } | null>(null);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchCourses();
    if (user) {
      fetchEnrollments();
    }
  }, [user]);

  const fetchCourses = async () => {
    const { data, error } = await supabase
      .from('courses')
      .select('*')
      .eq('is_active', true)
      .order('name');

    if (error) {
      toast.error('Failed to load courses');
    } else {
      // Deduplicate by name (show each course once)
      const uniqueCourses = new Map<string, Course>();
      (data || []).forEach(c => {
        if (!uniqueCourses.has(c.name)) {
          uniqueCourses.set(c.name, c as Course);
        }
      });
      setCourses(Array.from(uniqueCourses.values()));
    }
    setIsLoading(false);
  };

  const fetchEnrollments = async () => {
    if (!user) return;
    
    const { data, error } = await supabase
      .from('enrollments')
      .select('course_id, status, selected_level')
      .eq('user_id', user.id);

    if (!error && data) {
      setEnrollments(data as Enrollment[]);
    }
  };

  const handleEnrollClick = (courseId: string) => {
    if (!user) {
      toast.error('Please login to enroll in courses');
      navigate('/auth');
      return;
    }
    const course = courses.find(c => c.id === courseId);
    if (course) {
      setLevelDialog({ courseId, courseName: course.name });
    }
  };

  const handleConfirmEnroll = async (courseId: string, level: number, gradeCardFile?: File) => {
    if (!user) return;

    let gradeCardUrl: string | null = null;

    // Upload grade card if provided (levels 2+)
    if (gradeCardFile) {
      const fileExt = gradeCardFile.name.split('.').pop();
      const fileName = `${user.id}/enrollment-gradecards/${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('exam-documents')
        .upload(fileName, gradeCardFile);
      if (uploadError) {
        toast.error('Failed to upload grade card. Please try again.');
        return;
      }
      gradeCardUrl = fileName;
    }

    const { error } = await supabase.from('enrollments').insert({
      user_id: user.id,
      course_id: courseId,
      status: 'pending',
      selected_level: level,
    });

    if (error) {
      if (error.code === '23505') {
        toast.error('You are already enrolled in this course at this level');
      } else {
        toast.error('Failed to enroll. Please try again.');
      }
    } else {
      toast.success('Enrollment request submitted! Awaiting approval.');
      fetchEnrollments();
    }
    setLevelDialog(null);
  };

  const filteredCourses = courses.filter(course => {
    return course.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      course.description?.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const getEnrollmentForCourse = (courseId: string) => {
    return enrollments.filter(e => e.course_id === courseId);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <section className="pt-24 pb-12 bg-gradient-to-b from-muted/50 to-background">
        <div className="container mx-auto px-4">
          <div className="text-center max-w-3xl mx-auto animate-fade-in">
            <h1 className="font-display text-4xl md:text-5xl font-bold text-foreground mb-4">
              Our Music <span className="text-gradient-gold">Courses</span>
            </h1>
            <p className="text-muted-foreground text-lg mb-8">
              Explore our comprehensive range of music courses taught by experienced 
              masters. Each course offers 7 progressive levels from Beginner to Professional.
            </p>

            <div className="max-w-md mx-auto">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search courses..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="container mx-auto px-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-accent" />
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-muted-foreground text-lg">No courses found matching your criteria.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {filteredCourses.map((course, index) => {
                const courseEnrollments = getEnrollmentForCourse(course.id);
                const latestEnrollment = courseEnrollments.length > 0 ? courseEnrollments[0] : null;
                
                return (
                  <div 
                    key={course.id}
                    className="animate-fade-in"
                    style={{ animationDelay: `${index * 100}ms` }}
                  >
                    <CourseCard
                      id={course.id}
                      name={course.name}
                      description={course.description || ''}
                      duration={course.duration || 'TBD'}
                      fees={course.fees || 0}
                      imageUrl={course.image_url || undefined}
                      onEnroll={handleEnrollClick}
                      isEnrolled={!!latestEnrollment}
                      enrollmentStatus={latestEnrollment?.status}
                      enrolledLevel={latestEnrollment?.selected_level}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {levelDialog && (
        <LevelSelectionDialog
          courseName={levelDialog.courseName}
          courseId={levelDialog.courseId}
          onConfirm={handleConfirmEnroll}
          onClose={() => setLevelDialog(null)}
          existingLevels={enrollments
            .filter(e => e.course_id === levelDialog.courseId)
            .map(e => e.selected_level)}
        />
      )}

      <Footer />
    </div>
  );
};

export default Courses;
