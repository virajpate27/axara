import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { CheckCircle, X, Upload, FileText } from 'lucide-react';

interface LevelSelectionDialogProps {
  courseName: string;
  courseId: string;
  onConfirm: (courseId: string, level: number, gradeCardFile?: File) => void;
  onClose: () => void;
  existingLevels?: number[];
}

const LEVELS = [
  { level: 1, name: 'Level 1 – Beginner', description: 'Introduction to basics, posture, and foundational techniques.' },
  { level: 2, name: 'Level 2 – Beginner+', description: 'Building on basics with simple compositions and rhythm patterns.' },
  { level: 3, name: 'Level 3 – Intermediate', description: 'Complex compositions, raga introduction, and performance skills.' },
  { level: 4, name: 'Level 4 – Intermediate+', description: 'Advanced raga exploration, improvisation, and creative expression.' },
  { level: 5, name: 'Level 5 – Advanced', description: 'Mastering complex ragas, taal systems, and stage performance.' },
  { level: 6, name: 'Level 6 – Advanced+', description: 'Professional-level compositions, concerts, and teaching readiness.' },
  { level: 7, name: 'Level 7 – Professional', description: 'Mastery level: solo performances, composition, and mentoring.' },
];

const LevelSelectionDialog = ({
  courseName,
  courseId,
  onConfirm,
  onClose,
  existingLevels = [],
}: LevelSelectionDialogProps) => {
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [gradeCardFile, setGradeCardFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const requiresGradeCard = selectedLevel !== null && selectedLevel >= 2;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      if (!validTypes.includes(file.type)) {
        alert('Please upload a PDF, JPG, or PNG file');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        alert('File size must be under 5MB');
        return;
      }
      setGradeCardFile(file);
    }
  };

  const canConfirm = selectedLevel !== null && (!requiresGradeCard || gradeCardFile !== null);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-background rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between p-6 border-b">
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">Select Level</h2>
            <p className="text-sm text-muted-foreground mt-1">{courseName}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {LEVELS.map((l) => {
            const isEnrolled = existingLevels.includes(l.level);
            const isSelected = selectedLevel === l.level;

            return (
              <div
                key={l.level}
                onClick={() => {
                  if (!isEnrolled) {
                    setSelectedLevel(l.level);
                    if (l.level < 2) setGradeCardFile(null);
                  }
                }}
                className={`p-4 rounded-lg border-2 transition-all cursor-pointer ${
                  isEnrolled
                    ? 'bg-muted/50 border-border cursor-not-allowed opacity-60'
                    : isSelected
                    ? 'border-accent bg-accent/5 shadow-md'
                    : 'border-border hover:border-accent/50 hover:bg-muted/30'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-foreground">{l.name}</h4>
                      {isEnrolled && (
                        <Badge variant="secondary" className="text-xs">Already Enrolled</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">{l.description}</p>
                    {l.level >= 2 && !isEnrolled && (
                      <p className="text-xs text-destructive mt-1">* Previous level grade card required</p>
                    )}
                  </div>
                  {isSelected && (
                    <CheckCircle className="w-6 h-6 text-accent flex-shrink-0 ml-3" />
                  )}
                </div>
              </div>
            );
          })}

          {/* Grade card upload section */}
          {requiresGradeCard && (
            <div className="p-4 border-2 border-dashed border-accent/40 rounded-lg bg-accent/5">
              <Label className="text-sm font-semibold mb-2 block">
                Upload Previous Level Grade Card (Required for Level {selectedLevel})
              </Label>
              <p className="text-xs text-muted-foreground mb-3">
                Please upload your Level {selectedLevel! - 1} grade card. Accepted: PDF, JPG, PNG (max 5MB)
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={handleFileChange}
                className="hidden"
              />
              {gradeCardFile ? (
                <div className="flex items-center gap-3 p-3 bg-background rounded-lg border">
                  <FileText className="w-5 h-5 text-accent" />
                  <span className="text-sm flex-1 truncate">{gradeCardFile.name}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      setGradeCardFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-4 h-4" /> Choose File
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 p-6 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-accent text-accent-foreground hover:bg-accent/90"
            disabled={!canConfirm}
            onClick={() => selectedLevel && onConfirm(courseId, selectedLevel, gradeCardFile || undefined)}
          >
            Confirm Enrollment
          </Button>
        </div>
      </div>
    </div>
  );
};

export default LevelSelectionDialog;
