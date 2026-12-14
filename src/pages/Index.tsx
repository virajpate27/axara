import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import FaqSection from '@/components/FaqSection';
import HeroSection from '@/components/HeroSection';
import CourseCard from '@/components/CourseCard';
import LevelSelectionDialog from '@/components/LevelSelectionDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { ArrowRight, Award, Users, BookOpen, Clock, Star, Quote, Loader2, Send } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

interface Course {
  id: string;
  name: string;
  description: string;
  duration: string;
  fees: number;
  level: 'beginner' | 'intermediate' | 'advanced';
}

interface Enrollment {
  course_id: string;
  status: 'pending' | 'approved' | 'rejected';
  selected_level: number;
}

interface Review {
  id: string;
  name: string;
  message: string;
  rating: number;
  created_at: string;
}

const Index = () => {
  const [featuredCourses, setFeaturedCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [levelDialog, setLevelDialog] = useState<{ courseId: string; courseName: string } | null>(null);
  
  // Review form
  const [reviewForm, setReviewForm] = useState({ name: '', email: '', message: '', rating: 5 });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewErrors, setReviewErrors] = useState<Record<string, string>>({});
  
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchFeaturedCourses();
    fetchReviews();
    if (user) fetchEnrollments();
  }, [user]);

  const fetchFeaturedCourses = async () => {
    const { data } = await supabase
      .from('courses')
      .select('*')
      .eq('is_active', true)
      .limit(8);
    
    const unique = new Map<string, Course>();
    (data || []).forEach(c => {
      if (!unique.has(c.name)) unique.set(c.name, c as Course);
    });
    setFeaturedCourses(Array.from(unique.values()).slice(0, 4));
    setIsLoading(false);
  };

  const fetchReviews = async () => {
    const { data } = await supabase
      .from('reviews')
      .select('id, name, message, rating, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(6);
    if (data) setReviews(data);
  };

  const fetchEnrollments = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('enrollments')
      .select('course_id, status, selected_level')
      .eq('user_id', user.id);
    if (data) setEnrollments(data as Enrollment[]);
  };

  const handleEnrollClick = (courseId: string) => {
    if (!user) {
      toast.error('Please login to enroll');
      navigate('/auth');
      return;
    }
    const course = featuredCourses.find(c => c.id === courseId);
    if (course) {
      setLevelDialog({ courseId, courseName: course.name });
    }
  };

  const handleConfirmEnroll = async (courseId: string, level: number) => {
    if (!user) return;
    const { error } = await supabase.from('enrollments').insert({
      user_id: user.id,
      course_id: courseId,
      status: 'pending',
      selected_level: level,
    });

    if (error) {
      if (error.code === '23505') {
        toast.error('You are already enrolled at this level');
      } else {
        toast.error('Failed to enroll');
      }
    } else {
      toast.success('Enrollment submitted!');
      fetchEnrollments();
    }
    setLevelDialog(null);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewErrors({});

    const errors: Record<string, string> = {};
    if (!reviewForm.name.trim()) errors.name = 'Name is required';
    if (!/^[A-Za-z\s]+$/.test(reviewForm.name)) errors.name = 'Name must contain only alphabets';
    if (!reviewForm.email.trim()) errors.email = 'Email is required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reviewForm.email)) errors.email = 'Invalid email';
    if (!reviewForm.message.trim()) errors.message = 'Review message is required';
    if (reviewForm.message.length < 10) errors.message = 'Message must be at least 10 characters';

    if (Object.keys(errors).length > 0) {
      setReviewErrors(errors);
      return;
    }

    setSubmittingReview(true);
    const { error } = await supabase.from('reviews').insert({
      name: reviewForm.name,
      email: reviewForm.email,
      message: reviewForm.message,
      rating: reviewForm.rating,
    });

    if (error) {
      toast.error('Failed to submit review');
    } else {
      toast.success('Review submitted! It will be visible after admin approval.');
      setReviewForm({ name: '', email: '', message: '', rating: 5 });
    }
    setSubmittingReview(false);
  };

  const features = [
    { icon: Award, title: 'Certified Courses', description: 'Get recognized certifications upon completing your music courses.' },
    { icon: Users, title: 'Expert Teachers', description: 'Learn from masters with decades of experience in classical music.' },
    { icon: BookOpen, title: 'Structured Curriculum', description: 'Follow a well-designed curriculum from beginner to advanced levels.' },
    { icon: Clock, title: 'Flexible Timings', description: 'Choose batch timings that suit your schedule.' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <HeroSection />

      {/* Why Choose Us */}
      <section className="py-20 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12 animate-fade-in">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
              Why Choose <span className="text-gradient-gold">Axara Music Academy?</span>
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              Experience the best in music education with our unique approach to teaching.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <div key={index} className="card-musical p-6 text-center animate-fade-in" style={{ animationDelay: `${index * 100}ms` }}>
                <div className="w-14 h-14 rounded-xl bg-accent/10 flex items-center justify-center mx-auto mb-4">
                  <feature.icon className="w-7 h-7 text-accent" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-2">{feature.title}</h3>
                <p className="text-muted-foreground text-sm">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Courses */}
      <section className="py-20 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between mb-12">
            <div className="animate-fade-in">
              <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-2">
                Featured <span className="text-gradient-gold">Courses</span>
              </h2>
              <p className="text-muted-foreground">Start your musical journey with our popular courses.</p>
            </div>
            <Link to="/courses" className="animate-fade-in animation-delay-200">
              <Button variant="outline" className="gap-2">View All<ArrowRight className="w-4 h-4" /></Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {featuredCourses.map((course, index) => {
              const courseEnrollments = enrollments.filter(e => e.course_id === course.id);
              const latest = courseEnrollments.length > 0 ? courseEnrollments[0] : null;
              return (
                <div key={course.id} className="animate-fade-in" style={{ animationDelay: `${index * 100}ms` }}>
                  <CourseCard
                    id={course.id}
                    name={course.name}
                    description={course.description || ''}
                    duration={course.duration || 'TBD'}
                    fees={course.fees || 0}
                    onEnroll={handleEnrollClick}
                    isEnrolled={!!latest}
                    enrollmentStatus={latest?.status}
                    enrolledLevel={latest?.selected_level}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Reviews Section */}
      <section className="py-20 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12 animate-fade-in">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
              What Our <span className="text-gradient-gold">Students Say</span>
            </h2>
            <p className="text-muted-foreground text-lg">Hear from our community of passionate music learners.</p>
          </div>

          {/* Display approved reviews */}
          {reviews.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
              {reviews.map((review, index) => (
                <div key={review.id} className="card-musical p-6 animate-fade-in" style={{ animationDelay: `${index * 100}ms` }}>
                  <Quote className="w-8 h-8 text-accent/30 mb-4" />
                  <p className="text-foreground mb-4 italic">"{review.message}"</p>
                  <div className="flex items-center gap-1 mb-3">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className={`w-4 h-4 ${i < review.rating ? 'fill-accent text-accent' : 'text-muted'}`} />
                    ))}
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">{review.name}</p>
                    <p className="text-xs text-muted-foreground">{new Date(review.created_at).toLocaleDateString()}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-muted-foreground mb-12">No reviews yet. Be the first to share your experience!</p>
          )}

          {/* Review Submission Form */}
          <div className="max-w-xl mx-auto">
            <div className="card-musical p-8">
              <h3 className="font-display text-xl font-semibold text-foreground mb-4 text-center">
                Share Your Experience
              </h3>
              <form onSubmit={handleSubmitReview} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Name <span className="text-destructive">*</span></Label>
                    <Input
                      placeholder="Your name"
                      value={reviewForm.name}
                      onChange={(e) => setReviewForm(prev => ({ ...prev, name: e.target.value.replace(/[^A-Za-z\s]/g, '') }))}
                      className={reviewErrors.name ? 'border-destructive' : ''}
                    />
                    {reviewErrors.name && <p className="text-xs text-destructive">{reviewErrors.name}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Email <span className="text-destructive">*</span></Label>
                    <Input
                      type="email"
                      placeholder="Your email"
                      value={reviewForm.email}
                      onChange={(e) => setReviewForm(prev => ({ ...prev, email: e.target.value }))}
                      className={reviewErrors.email ? 'border-destructive' : ''}
                    />
                    {reviewErrors.email && <p className="text-xs text-destructive">{reviewErrors.email}</p>}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Rating</Label>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewForm(prev => ({ ...prev, rating: star }))}
                        className="p-1"
                      >
                        <Star className={`w-6 h-6 ${star <= reviewForm.rating ? 'fill-accent text-accent' : 'text-muted-foreground'}`} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Your Review <span className="text-destructive">*</span></Label>
                  <Textarea
                    placeholder="Share your experience..."
                    rows={4}
                    value={reviewForm.message}
                    onChange={(e) => setReviewForm(prev => ({ ...prev, message: e.target.value }))}
                    className={reviewErrors.message ? 'border-destructive' : ''}
                  />
                  {reviewErrors.message && <p className="text-xs text-destructive">{reviewErrors.message}</p>}
                </div>

                <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 gap-2" disabled={submittingReview}>
                  {submittingReview ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Submit Review
                </Button>
                <p className="text-xs text-muted-foreground text-center">Reviews are published after admin approval.</p>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-hero-pattern">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center animate-fade-in">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-4">
              Ready to Start Your Musical Journey?
            </h2>
            <p className="text-primary-foreground/80 text-lg mb-8">
              Join thousands of students learning music at Axara Music Academy. 
              Enroll today and discover your musical potential.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link to="/courses">
                <Button size="lg" className="btn-gold gap-2">Explore Courses<ArrowRight className="w-4 h-4" /></Button>
              </Link>
              <Link to="/inquiry">
                <Button size="lg" variant="outline" className="border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10">
                  Contact Us
                </Button>
              </Link>
            </div>
          </div>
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

      <FaqSection />
      <Footer />
    </div>
  );
};

export default Index;
