import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger 
} from '@/components/ui/dialog';
import DocumentViewer from './DocumentViewer';
import { Eye, User, FileText, MapPin, Phone, Calendar } from 'lucide-react';

interface ExamRegistration {
  id: string;
  exam_level: string;
  status: string;
  created_at: string;
  aadhaar_number?: string | null;
  aadhaar_card_url?: string | null;
  passport_photo_url?: string | null;
  signature_url?: string | null;
  grade_cards_urls?: string[] | null;
  date_of_birth?: string | null;
  permanent_address?: string | null;
  emergency_contact?: string | null;
  notes?: string | null;
  user_id: string;
  profile: {
    full_name: string;
    email: string;
    student_id: string;
    mobile_number: string | null;
  };
  course: { name: string };
}

interface ExamDetailsDialogProps {
  exam: ExamRegistration;
}

const ExamDetailsDialog = ({ exam }: ExamDetailsDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showAadhaar, setShowAadhaar] = useState(false);

  const maskAadhaar = (aadhaar: string) => {
    const digits = aadhaar.replace(/\s/g, '');
    return `XXXX XXXX ${digits.slice(-4)}`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Eye className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Exam Registration Details
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Student Information */}
          <div className="space-y-4">
            <h3 className="font-semibold flex items-center gap-2">
              <User className="w-4 h-4" />
              Student Information
            </h3>
            <div className="grid grid-cols-2 gap-4 bg-muted/50 p-4 rounded-lg">
              <div>
                <span className="text-sm text-muted-foreground">Full Name</span>
                <p className="font-medium">{exam.profile?.full_name}</p>
              </div>
              <div>
                <span className="text-sm text-muted-foreground">Student ID</span>
                <p className="font-mono">{exam.profile?.student_id}</p>
              </div>
              <div>
                <span className="text-sm text-muted-foreground">Email</span>
                <p>{exam.profile?.email}</p>
              </div>
              <div>
                <span className="text-sm text-muted-foreground">Mobile</span>
                <p>{exam.profile?.mobile_number || '-'}</p>
              </div>
              {exam.date_of_birth && (
                <div>
                  <span className="text-sm text-muted-foreground">Date of Birth</span>
                  <p>{new Date(exam.date_of_birth).toLocaleDateString()}</p>
                </div>
              )}
              {exam.emergency_contact && (
                <div>
                  <span className="text-sm text-muted-foreground">Emergency Contact</span>
                  <p>{exam.emergency_contact}</p>
                </div>
              )}
            </div>
            
            {exam.permanent_address && (
              <div className="bg-muted/50 p-4 rounded-lg">
                <span className="text-sm text-muted-foreground flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> Permanent Address
                </span>
                <p className="mt-1">{exam.permanent_address}</p>
              </div>
            )}
          </div>

          {/* Exam Information */}
          <div className="space-y-4">
            <h3 className="font-semibold">Exam Information</h3>
            <div className="grid grid-cols-2 gap-4 bg-muted/50 p-4 rounded-lg">
              <div>
                <span className="text-sm text-muted-foreground">Course</span>
                <p className="font-medium">{exam.course?.name}</p>
              </div>
              <div>
                <span className="text-sm text-muted-foreground">Exam Level</span>
                <p className="capitalize">{exam.exam_level}</p>
              </div>
              <div>
                <span className="text-sm text-muted-foreground">Status</span>
                <Badge variant={exam.status === 'approved' ? 'default' : 'secondary'}>
                  {exam.status}
                </Badge>
              </div>
              <div>
                <span className="text-sm text-muted-foreground">Registered On</span>
                <p>{new Date(exam.created_at).toLocaleDateString()}</p>
              </div>
            </div>
          </div>

          {/* Aadhaar Information */}
          {exam.aadhaar_number && (
            <div className="space-y-4">
              <h3 className="font-semibold">Identity Verification</h3>
              <div className="bg-muted/50 p-4 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm text-muted-foreground">Aadhaar Number</span>
                    <p className="font-mono">
                      {showAadhaar ? exam.aadhaar_number : maskAadhaar(exam.aadhaar_number)}
                    </p>
                  </div>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => setShowAadhaar(!showAadhaar)}
                  >
                    {showAadhaar ? 'Hide' : 'Show'}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Documents */}
          <div className="space-y-4">
            <h3 className="font-semibold">Uploaded Documents</h3>
            <div className="space-y-3 bg-muted/50 p-4 rounded-lg">
              <DocumentViewer 
                url={exam.aadhaar_card_url || null} 
                label="Aadhaar Card" 
                userId={exam.user_id}
              />
              <DocumentViewer 
                url={exam.passport_photo_url || null} 
                label="Passport Photo" 
                userId={exam.user_id}
              />
              <DocumentViewer 
                url={exam.signature_url || null} 
                label="Signature" 
                userId={exam.user_id}
              />
              
              {exam.grade_cards_urls && exam.grade_cards_urls.length > 0 && (
                <div className="pt-2 border-t">
                  <span className="text-sm text-muted-foreground">Grade Cards</span>
                  <div className="space-y-2 mt-2">
                    {exam.grade_cards_urls.map((url, index) => (
                      <DocumentViewer 
                        key={index}
                        url={url} 
                        label={`Grade Card ${index + 1}`} 
                        userId={exam.user_id}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Notes */}
          {exam.notes && (
            <div className="space-y-2">
              <h3 className="font-semibold">Additional Notes</h3>
              <div className="bg-muted/50 p-4 rounded-lg">
                <p className="text-sm">{exam.notes}</p>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ExamDetailsDialog;
