import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Loader2, FileText, AlertCircle, CheckCircle, Lock, Info, ChevronRight, ChevronLeft, HelpCircle, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import FileUploadField from '@/components/exam/FileUploadField';
import AadhaarInput from '@/components/exam/AadhaarInput';

interface EnrolledCourse {
  id: string;
  course_id: string;
  course: {
    id: string;
    name: string;
    level: string;
  };
}

type StudentStatus = '' | 'new_user' | 'first_time_exam' | 'two_or_more_exams';

interface FormData {
  selectedCourse: string;
  examLevel: string;
  notes: string;
  aadhaarNumber: string;
  dateOfBirth: string;
  permanentAddress: string;
  emergencyContact: string;
  alternateMobile: string;
  studentStatus: StudentStatus;
  aadhaarCard: File[];
  passportPhoto: File[];
  signature: File[];
  gradeCard1: File[];
  gradeCard2: File[];
}

interface FormErrors {
  [key: string]: string;
}

const STEPS = [
  { id: 1, label: 'Course & Status' },
  { id: 2, label: 'Personal Details' },
  { id: 3, label: 'Documents' },
];

const EXAM_LEVELS = [
  { value: '1', label: 'Level 1' },
  { value: '2', label: 'Level 2' },
  { value: '3', label: 'Level 3' },
  { value: '4', label: 'Level 4' },
  { value: '5', label: 'Level 5' },
  { value: '6', label: 'Level 6' },
  { value: '7', label: 'Level 7' },
];

const ExamRegistration = () => {
  const [enrolledCourses, setEnrolledCourses] = useState<EnrolledCourse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isReturningUser, setIsReturningUser] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [savedPhotoUrl, setSavedPhotoUrl] = useState<string | null>(null);
  const [savedSignatureUrl, setSavedSignatureUrl] = useState<string | null>(null);

  const [autoLevelMessage, setAutoLevelMessage] = useState('');

  const [formData, setFormData] = useState<FormData>({
    selectedCourse: '',
    examLevel: '',
    notes: '',
    aadhaarNumber: '',
    dateOfBirth: '',
    permanentAddress: '',
    emergencyContact: '',
    alternateMobile: '',
    studentStatus: '',
    aadhaarCard: [],
    passportPhoto: [],
    signature: [],
    gradeCard1: [],
    gradeCard2: [],
  });

  const [errors, setErrors] = useState<FormErrors>({});

  const { user, profile, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
      return;
    }
    if (user) {
      fetchUserData();
    }
  }, [user, authLoading, navigate]);

  const fetchUserData = async () => {
    if (!user) return;

    const { data: coursesData, error: coursesError } = await supabase
      .from('enrollments')
      .select(`id, course_id, course:courses (id, name, level)`)
      .eq('user_id', user.id)
      .eq('status', 'approved');

    if (coursesError) {
      toast.error('Failed to load enrolled courses');
    } else {
      setEnrolledCourses(coursesData as unknown as EnrolledCourse[]);
    }

    const { data: profileData } = await supabase
      .from('profiles')
      .select('aadhaar_number, date_of_birth, permanent_address, alternate_mobile, passport_photo_url, signature_url, mobile_number, full_name')
      .eq('user_id', user.id)
      .maybeSingle();

    if (profileData && profileData.aadhaar_number) {
      setIsReturningUser(true);
      setSavedPhotoUrl(profileData.passport_photo_url);
      setSavedSignatureUrl(profileData.signature_url);

      setFormData(prev => ({
        ...prev,
        aadhaarNumber: profileData.aadhaar_number || '',
        dateOfBirth: profileData.date_of_birth || '',
        permanentAddress: profileData.permanent_address || '',
        alternateMobile: profileData.alternate_mobile || '',
      }));
    }

    setIsLoading(false);
  };

  const updateField = (field: keyof FormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }

    // Auto-fill exam level when course is selected
    if (field === 'selectedCourse' && value) {
      const enrollment = enrolledCourses.find(e => e.course_id === value);
      if (enrollment) {
        // Fetch the selected_level from the enrollment
        supabase
          .from('enrollments')
          .select('selected_level')
          .eq('id', enrollment.id)
          .maybeSingle()
          .then(({ data }) => {
            if (data?.selected_level) {
              const level = String(data.selected_level);
              setFormData(prev => ({ ...prev, examLevel: level }));
              setAutoLevelMessage(`Auto-selected Level ${level} based on your enrollment`);
            }
          });
      }
    }
  };

  // Determine how many previous mark cards are needed based on exam level
  const getRequiredPreviousLevels = (): number => {
    const level = parseInt(formData.examLevel);
    if (isNaN(level) || level <= 1) return 0;
    return level - 1;
  };

  const validateStep = (step: number): boolean => {
    const newErrors: FormErrors = {};

    if (step === 1) {
      if (!formData.selectedCourse) newErrors.selectedCourse = 'Please select a course';
      if (!formData.examLevel) newErrors.examLevel = 'Please select an exam level';
    }

    if (step === 2) {
      if (!isReturningUser) {
        const aadhaarDigits = formData.aadhaarNumber.replace(/\s/g, '');
        if (!aadhaarDigits) {
          newErrors.aadhaarNumber = 'Aadhaar number is required';
        } else if (aadhaarDigits.length !== 12) {
          newErrors.aadhaarNumber = 'Aadhaar number must be 12 digits';
        }
        if (!formData.dateOfBirth) newErrors.dateOfBirth = 'Date of birth is required';
        if (!formData.permanentAddress?.trim()) newErrors.permanentAddress = 'Permanent address is required';
      }

      const emergencyDigits = formData.emergencyContact.replace(/\D/g, '');
      if (!emergencyDigits) {
        newErrors.emergencyContact = 'Emergency contact is required';
      } else if (emergencyDigits.length !== 10) {
        newErrors.emergencyContact = 'Enter a valid 10-digit number';
      }

      if (!isReturningUser) {
        const altMobile = formData.alternateMobile.replace(/\D/g, '');
        if (altMobile && altMobile.length !== 10) {
          newErrors.alternateMobile = 'Enter a valid 10-digit number';
        }
      }
    }

    if (step === 3) {
      if (!isReturningUser) {
        if (formData.aadhaarCard.length === 0) newErrors.aadhaarCard = 'Aadhaar card upload is required';
        if (formData.passportPhoto.length === 0 && !savedPhotoUrl) newErrors.passportPhoto = 'Passport photo is required';
        if (formData.signature.length === 0 && !savedSignatureUrl) newErrors.signature = 'Signature is required';
      }

      const requiredPrevLevels = getRequiredPreviousLevels();
      if (requiredPrevLevels >= 1 && formData.gradeCard1.length === 0) {
        newErrors.gradeCard1 = 'Previous mark card(s) are required';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => Math.min(prev + 1, 3));
    } else {
      toast.error('Please fix the errors before proceeding');
    }
  };

  const handleBack = () => {
    setCurrentStep(prev => Math.max(prev - 1, 1));
  };

  const uploadFile = async (file: File, folder: string): Promise<string> => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${user?.id}/${folder}/${Date.now()}.${fileExt}`;
    const { error } = await supabase.storage.from('exam-documents').upload(fileName, file);
    if (error) throw error;
    return fileName;
  };

  const handleSubmitClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(3)) {
      toast.error('Please fill in all required fields');
      return;
    }
    setShowConfirmation(true);
  };

  const handleConfirmedSubmit = async () => {
    setShowConfirmation(false);
    setIsSubmitting(true);
    setUploadProgress(10);

    try {
      let aadhaarCardUrl = '';
      let passportPhotoUrl = savedPhotoUrl || '';
      let signatureUrl = savedSignatureUrl || '';

      if (formData.aadhaarCard.length > 0) {
        aadhaarCardUrl = await uploadFile(formData.aadhaarCard[0], 'aadhaar');
      }
      setUploadProgress(20);

      if (formData.passportPhoto.length > 0) {
        passportPhotoUrl = await uploadFile(formData.passportPhoto[0], 'photo');
      }
      setUploadProgress(35);

      if (formData.signature.length > 0) {
        signatureUrl = await uploadFile(formData.signature[0], 'signature');
      }
      setUploadProgress(50);

      setUploadProgress(65);

      const gradeCardsUrls: string[] = [];
      if (formData.gradeCard1.length > 0) {
        const url = await uploadFile(formData.gradeCard1[0], 'gradecards');
        gradeCardsUrls.push(url);
      }
      setUploadProgress(80);

      // Save personal details to profile permanently (first-time only)
      if (!isReturningUser) {
        const { error: profileError } = await supabase
          .from('profiles')
          .update({
            aadhaar_number: formData.aadhaarNumber.replace(/\s/g, ''),
            date_of_birth: formData.dateOfBirth,
            permanent_address: formData.permanentAddress,
            alternate_mobile: formData.alternateMobile || null,
            passport_photo_url: passportPhotoUrl,
            signature_url: signatureUrl,
          })
          .eq('user_id', user?.id as string);

        if (profileError) {
          console.error('Profile update error:', profileError);
        }
      }

      setUploadProgress(90);

      // Create exam registration - map level number to enum
      const levelMap: Record<string, 'beginner' | 'intermediate' | 'advanced'> = {
        '1': 'beginner', '2': 'beginner', '3': 'intermediate',
        '4': 'intermediate', '5': 'advanced', '6': 'advanced', '7': 'advanced',
      };

      const { error } = await supabase.from('exam_registrations').insert({
        user_id: user?.id as string,
        course_id: formData.selectedCourse,
        exam_level: levelMap[formData.examLevel] || 'beginner',
        notes: `Level ${formData.examLevel}${formData.notes ? '. ' + formData.notes : ''}`,
        aadhaar_number: formData.aadhaarNumber.replace(/\s/g, ''),
        aadhaar_card_url: aadhaarCardUrl || null,
        passport_photo_url: passportPhotoUrl,
        signature_url: signatureUrl,
        grade_cards_urls: gradeCardsUrls.length > 0 ? gradeCardsUrls : null,
        date_of_birth: formData.dateOfBirth,
        permanent_address: formData.permanentAddress,
        emergency_contact: formData.emergencyContact,
      });

      setUploadProgress(100);

      if (error) {
        if (error.code === '23505') {
          toast.error('You have already registered for an exam in this course');
        } else {
          throw error;
        }
      } else {
        setShowSuccess(true);
        toast.success('Exam registration submitted successfully!');
      }
    } catch (error) {
      console.error('Error submitting form:', error);
      toast.error('Failed to register for exam. Please try again.');
    }

    setIsSubmitting(false);
    setUploadProgress(0);
  };

  const resetForm = () => {
    setShowSuccess(false);
    setCurrentStep(1);
    setFormData(prev => ({
      selectedCourse: '',
      examLevel: '',
      notes: '',
      aadhaarNumber: prev.aadhaarNumber,
      dateOfBirth: prev.dateOfBirth,
      permanentAddress: prev.permanentAddress,
      emergencyContact: '',
      alternateMobile: prev.alternateMobile,
      studentStatus: '',
      aadhaarCard: [],
      passportPhoto: [],
      signature: [],
      gradeCard1: [],
      gradeCard2: [],
    }));
    fetchUserData();
  };

  const maskedAadhaar = (aadhaar: string) => {
    const digits = aadhaar.replace(/\s/g, '');
    if (digits.length !== 12) return aadhaar;
    return `XXXX XXXX ${digits.slice(8)}`;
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

  if (showSuccess) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <section className="pt-24 pb-20">
          <div className="container mx-auto px-4">
            <div className="max-w-lg mx-auto text-center animate-fade-in">
              <div className="w-20 h-20 mx-auto bg-accent/15 rounded-full flex items-center justify-center mb-6">
                <CheckCircle className="w-10 h-10 text-accent" />
              </div>
              <h1 className="font-display text-3xl font-bold text-foreground mb-3">
                Registration Successful!
              </h1>
              <p className="text-muted-foreground mb-6">
                Your exam registration has been submitted. You will be notified once the admin reviews your application.
              </p>
              <div className="flex gap-3 justify-center">
                <Button variant="outline" onClick={() => navigate('/dashboard')}>
                  Go to Dashboard
                </Button>
                <Button className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={resetForm}>
                  Register Another Exam
                </Button>
              </div>
            </div>
          </div>
        </section>
        <Footer />
      </div>
    );
  }

  const requiredPrevLevels = getRequiredPreviousLevels();

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <section className="pt-24 pb-20">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-8 animate-fade-in">
              <h1 className="font-display text-4xl font-bold text-foreground mb-4">
                Exam <span className="text-gradient-gold">Registration</span>
              </h1>
              <p className="text-muted-foreground">
                Register for your music examination. Only enrolled and approved students can register.
              </p>
            </div>

            {enrolledCourses.length === 0 ? (
              <Alert className="animate-fade-in animation-delay-200">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <strong>You are not enrolled in any approved courses.</strong>
                  <br />
                  Please enroll in a course first and wait for approval before registering for an exam.
                  <br />
                  <Button variant="link" className="p-0 h-auto text-accent" onClick={() => navigate('/courses')}>
                    Browse Courses →
                  </Button>
                </AlertDescription>
              </Alert>
            ) : (
              <div className="card-musical p-6 md:p-8 animate-fade-in animation-delay-200">
                {/* Progress Steps */}
                <div className="flex items-center justify-between mb-8">
                  {STEPS.map((step, index) => (
                    <div key={step.id} className="flex items-center flex-1">
                      <div className="flex flex-col items-center flex-shrink-0">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold transition-colors ${
                            currentStep > step.id
                              ? 'bg-accent text-accent-foreground'
                              : currentStep === step.id
                              ? 'bg-accent text-accent-foreground ring-4 ring-accent/20'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {currentStep > step.id ? <CheckCircle className="w-5 h-5" /> : step.id}
                        </div>
                        <span className={`text-xs mt-1.5 text-center hidden sm:block ${currentStep >= step.id ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                          {step.label}
                        </span>
                      </div>
                      {index < STEPS.length - 1 && (
                        <div className={`flex-1 h-0.5 mx-2 mt-[-1rem] sm:mt-0 transition-colors ${currentStep > step.id ? 'bg-accent' : 'bg-muted'}`} />
                      )}
                    </div>
                  ))}
                </div>

                {/* Returning User Notice */}
                {isReturningUser && currentStep === 2 && (
                  <Alert className="mb-6 bg-accent/10 border-accent/20">
                    <ShieldCheck className="h-4 w-4 text-accent" />
                    <AlertDescription className="text-sm">
                      <strong>Welcome back!</strong> Your personal details are permanently saved and locked. Only an admin can update your personal information.
                    </AlertDescription>
                  </Alert>
                )}

                {/* Student Info Card */}
                <div className="bg-muted/50 rounded-lg p-4 mb-6">
                  <h3 className="font-semibold text-foreground mb-2 text-sm">Student Information</h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-muted-foreground">Name:</span>
                      <p className="font-medium">{profile?.full_name}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Student ID:</span>
                      <p className="font-medium">{profile?.student_id || 'Generating...'}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Email:</span>
                      <p className="font-medium">{profile?.email}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Mobile:</span>
                      <p className="font-medium">{profile?.mobile_number || 'Not provided'}</p>
                    </div>
                    {isReturningUser && formData.aadhaarNumber && (
                      <div>
                        <span className="text-muted-foreground">Aadhaar:</span>
                        <p className="font-medium">{maskedAadhaar(formData.aadhaarNumber)}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Confirmation Dialog */}
                {showConfirmation && (
                  <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-background rounded-lg p-6 max-w-md w-full shadow-xl">
                      <h3 className="font-semibold text-lg mb-3">Confirm Submission</h3>
                      <p className="text-muted-foreground text-sm mb-4">
                        Are you sure you want to submit your exam registration? 
                        {!isReturningUser && ' Your personal details will be permanently saved and locked for future registrations.'}
                      </p>
                      <div className="flex gap-3 justify-end">
                        <Button variant="outline" onClick={() => setShowConfirmation(false)}>
                          Cancel
                        </Button>
                        <Button className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={handleConfirmedSubmit}>
                          Confirm & Submit
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmitClick}>
                  {/* ====== STEP 1: Course & Level ====== */}
                  {currentStep === 1 && (
                    <div className="space-y-6 animate-fade-in">
                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Select Course <span className="text-destructive">*</span></Label>
                          <Select value={formData.selectedCourse} onValueChange={(v) => updateField('selectedCourse', v)}>
                            <SelectTrigger className={errors.selectedCourse ? 'border-destructive' : ''}>
                              <SelectValue placeholder="Choose a course" />
                            </SelectTrigger>
                            <SelectContent>
                              {enrolledCourses.map((enrollment) => (
                                <SelectItem key={enrollment.course_id} value={enrollment.course_id}>
                                  {enrollment.course.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {errors.selectedCourse && <p className="text-sm text-destructive">{errors.selectedCourse}</p>}
                        </div>

                        <div className="space-y-2">
                          <Label className="flex items-center gap-2">
                            Exam Level <span className="text-destructive">*</span>
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <HelpCircle className="w-4 h-4 text-muted-foreground cursor-help" />
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs">
                                  <p>Level is auto-selected based on your enrollment. For Level 2+, you must upload mark cards from all previous levels.</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </Label>
                          <Input
                            value={formData.examLevel ? `Level ${formData.examLevel}` : 'Select a course first'}
                            disabled
                            className="bg-muted cursor-not-allowed"
                          />
                          {autoLevelMessage && (
                            <p className="text-sm text-accent flex items-center gap-1">
                              <CheckCircle className="w-3 h-3" /> {autoLevelMessage}
                            </p>
                          )}
                          {errors.examLevel && <p className="text-sm text-destructive">{errors.examLevel}</p>}
                        </div>
                      </div>

                      {/* Level info */}
                      {formData.examLevel && (
                        <Alert className="bg-muted/50 border-border">
                          <Info className="h-4 w-4 text-muted-foreground" />
                          <AlertDescription className="text-sm text-muted-foreground">
                            {parseInt(formData.examLevel) === 1
                              ? 'Level 1: No previous mark cards required.'
                              : `Level ${formData.examLevel}: You must upload a single PDF or image containing mark cards from Level 1 to Level ${parseInt(formData.examLevel) - 1}.`
                            }
                          </AlertDescription>
                        </Alert>
                      )}

                      {/* Notes */}
                      <div className="space-y-2">
                        <Label htmlFor="notes">Additional Notes (Optional)</Label>
                        <Textarea
                          id="notes"
                          placeholder="Any special requirements or notes..."
                          value={formData.notes}
                          onChange={(e) => updateField('notes', e.target.value)}
                          rows={3}
                        />
                      </div>
                    </div>
                  )}

                  {/* ====== STEP 2: Personal Details ====== */}
                  {currentStep === 2 && (
                    <div className="space-y-6 animate-fade-in">
                      <h3 className="font-semibold flex items-center gap-2">
                        Personal Information
                        {isReturningUser && (
                          <span className="text-xs font-normal text-muted-foreground flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Fields locked from first registration
                          </span>
                        )}
                      </h3>
                      <div className="grid md:grid-cols-2 gap-4">
                        <AadhaarInput
                          value={formData.aadhaarNumber}
                          onChange={(v) => updateField('aadhaarNumber', v)}
                          error={errors.aadhaarNumber}
                          disabled={isReturningUser}
                        />

                        <div className="space-y-2">
                          <Label htmlFor="dob" className="flex items-center gap-2">
                            Date of Birth <span className="text-destructive">*</span>
                            {isReturningUser && <Lock className="w-3 h-3 text-muted-foreground" />}
                          </Label>
                          <Input
                            id="dob" type="date"
                            value={formData.dateOfBirth}
                            onChange={(e) => updateField('dateOfBirth', e.target.value)}
                            className={`${errors.dateOfBirth ? 'border-destructive' : ''} ${isReturningUser ? 'bg-muted cursor-not-allowed' : ''}`}
                            disabled={isReturningUser}
                          />
                          {errors.dateOfBirth && <p className="text-sm text-destructive">{errors.dateOfBirth}</p>}
                        </div>

                        <div className="space-y-2 md:col-span-2">
                          <Label htmlFor="address" className="flex items-center gap-2">
                            Permanent Address <span className="text-destructive">*</span>
                            {isReturningUser && <Lock className="w-3 h-3 text-muted-foreground" />}
                          </Label>
                          <Textarea
                            id="address"
                            placeholder="Enter your full permanent address"
                            value={formData.permanentAddress}
                            onChange={(e) => updateField('permanentAddress', e.target.value)}
                            rows={2}
                            className={`${errors.permanentAddress ? 'border-destructive' : ''} ${isReturningUser ? 'bg-muted cursor-not-allowed' : ''}`}
                            disabled={isReturningUser}
                          />
                          {errors.permanentAddress && <p className="text-sm text-destructive">{errors.permanentAddress}</p>}
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="emergency">
                            Emergency Contact (10-digit) <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            id="emergency" type="tel"
                            placeholder="e.g. 9876543210"
                            value={formData.emergencyContact}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                              updateField('emergencyContact', digits);
                            }}
                            maxLength={10}
                            className={errors.emergencyContact ? 'border-destructive' : ''}
                          />
                          {errors.emergencyContact && <p className="text-sm text-destructive">{errors.emergencyContact}</p>}
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="altMobile" className="flex items-center gap-2">
                            Alternate Mobile Number
                            {isReturningUser && <Lock className="w-3 h-3 text-muted-foreground" />}
                          </Label>
                          <Input
                            id="altMobile" type="tel"
                            placeholder="e.g. 9876543210 (optional)"
                            value={formData.alternateMobile}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                              updateField('alternateMobile', digits);
                            }}
                            maxLength={10}
                            className={`${errors.alternateMobile ? 'border-destructive' : ''} ${isReturningUser ? 'bg-muted cursor-not-allowed' : ''}`}
                            disabled={isReturningUser}
                          />
                          {errors.alternateMobile && <p className="text-sm text-destructive">{errors.alternateMobile}</p>}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ====== STEP 3: Documents ====== */}
                  {currentStep === 3 && (
                    <div className="space-y-6 animate-fade-in">
                      <h3 className="font-semibold">Required Documents</h3>
                      <p className="text-sm text-muted-foreground -mt-4">
                        Accepted formats: JPG, PNG, PDF. Max 5MB per file.
                      </p>

                      {isReturningUser && (
                        <Alert className="bg-accent/10 border-accent/20">
                          <ShieldCheck className="h-4 w-4 text-accent" />
                          <AlertDescription className="text-sm">
                            Your Aadhaar card, photograph, and signature are saved from your first registration. Only the candidate photo and mark cards (if applicable) are required.
                          </AlertDescription>
                        </Alert>
                      )}

                      <div className="grid md:grid-cols-2 gap-6">
                        {!isReturningUser && (
                          <>
                            <FileUploadField
                              id="aadhaar-card"
                              label="Aadhaar Card"
                              accept=".jpg,.jpeg,.png,.pdf"
                              required
                              value={formData.aadhaarCard}
                              onChange={(files) => updateField('aadhaarCard', files)}
                              error={errors.aadhaarCard}
                            />

                            <FileUploadField
                              id="passport-photo"
                              label="Passport Size Photograph"
                              accept=".jpg,.jpeg,.png"
                              required
                              value={formData.passportPhoto}
                              onChange={(files) => updateField('passportPhoto', files)}
                              error={errors.passportPhoto}
                            />

                            <FileUploadField
                              id="signature"
                              label="Signature Photo"
                              accept=".jpg,.jpeg,.png"
                              required
                              value={formData.signature}
                              onChange={(files) => updateField('signature', files)}
                              error={errors.signature}
                            />
                          </>
                        )}

                      </div>

                      {/* Conditional Mark Card Upload based on Level */}
                      {requiredPrevLevels === 0 ? (
                        <Alert className="bg-muted/50 border-border">
                          <Info className="h-4 w-4 text-muted-foreground" />
                          <AlertDescription className="text-sm text-muted-foreground">
                            Level 1: No previous mark card upload required.
                          </AlertDescription>
                        </Alert>
                      ) : (
                        <div>
                          <h4 className="font-medium text-sm mb-3">
                            Previous Mark Cards (Level 1 to {requiredPrevLevels})
                          </h4>
                          <p className="text-xs text-muted-foreground mb-3">
                            Upload a single PDF containing all previous level mark cards, or upload multiple images merged into one PDF.
                          </p>
                          <FileUploadField
                            id="grade-card-1"
                            label={`Previous Mark Cards (Level 1-${requiredPrevLevels})`}
                            accept=".jpg,.jpeg,.png,.pdf"
                            required
                            value={formData.gradeCard1}
                            onChange={(files) => updateField('gradeCard1', files)}
                            error={errors.gradeCard1}
                          />
                        </div>
                      )}

                      {/* Upload Progress */}
                      {isSubmitting && uploadProgress > 0 && (
                        <div className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span>Uploading documents...</span>
                            <span>{uploadProgress}%</span>
                          </div>
                          <div className="h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-accent transition-all duration-300"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <Alert className="bg-accent/10 border-accent/20">
                        <CheckCircle className="h-4 w-4 text-accent" />
                        <AlertDescription className="text-sm">
                          Exam dates and venue details will be shared after your registration is approved.
                        </AlertDescription>
                      </Alert>
                    </div>
                  )}

                  {/* Navigation Buttons */}
                  <div className="flex justify-between mt-8 pt-6 border-t">
                    {currentStep > 1 ? (
                      <Button type="button" variant="outline" onClick={handleBack} className="gap-2">
                        <ChevronLeft className="w-4 h-4" /> Back
                      </Button>
                    ) : (
                      <div />
                    )}

                    {currentStep < 3 ? (
                      <Button type="button" onClick={handleNext} className="bg-accent text-accent-foreground hover:bg-accent/90 gap-2">
                        Next <ChevronRight className="w-4 h-4" />
                      </Button>
                    ) : (
                      <Button
                        type="submit"
                        className="bg-accent text-accent-foreground hover:bg-accent/90 gap-2"
                        disabled={isSubmitting}
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Submitting...
                          </>
                        ) : (
                          <>
                            <FileText className="w-4 h-4" />
                            Register for Exam
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default ExamRegistration;
