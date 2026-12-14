import { Clock, DollarSign } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface CourseCardProps {
  id: string;
  name: string;
  description: string;
  duration: string;
  fees: number;
  imageUrl?: string;
  onEnroll: (courseId: string) => void;
  isEnrolled?: boolean;
  enrollmentStatus?: 'pending' | 'approved' | 'rejected';
  enrolledLevel?: number;
}

const CourseCard = ({
  id,
  name,
  description,
  duration,
  fees,
  onEnroll,
  isEnrolled,
  enrollmentStatus,
  enrolledLevel,
}: CourseCardProps) => {
  return (
    <div className="card-musical overflow-hidden group">
      <div className="h-40 bg-gradient-to-br from-primary/90 to-primary/70 relative overflow-hidden">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg%20width%3D%2260%22%20height%3D%2260%22%20viewBox%3D%220%200%2060%2060%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cg%20fill%3D%22none%22%20fill-rule%3D%22evenodd%22%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%220.05%22%3E%3Cpath%20d%3D%22M36%2034v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6%2034v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6%204V0H4v4H0v2h4v4h2V6h4V4H6z%22%2F%3E%3C%2Fg%3E%3C%2Fg%3E%3C%2Fsvg%3E')] opacity-50" />
        <div className="absolute top-4 right-4 w-12 h-12 rounded-full bg-accent/20 flex items-center justify-center group-hover:scale-110 transition-transform">
          <span className="text-2xl">🎵</span>
        </div>
      </div>

      <div className="p-5">
        <h3 className="font-display text-xl font-semibold text-foreground mb-2 group-hover:text-accent transition-colors">
          {name}
        </h3>
        <p className="text-muted-foreground text-sm line-clamp-2 mb-4">
          {description}
        </p>

        <div className="flex flex-wrap gap-4 mb-4">
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="w-4 h-4" />
            <span>{duration}</span>
          </div>
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <DollarSign className="w-4 h-4" />
            <span>₹{fees.toLocaleString()}</span>
          </div>
        </div>

        {isEnrolled ? (
          <Badge 
            variant="outline" 
            className={`w-full justify-center py-2 ${
              enrollmentStatus === 'approved' 
                ? 'bg-green-50 text-green-700 border-green-200'
                : enrollmentStatus === 'pending'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {enrollmentStatus === 'approved' 
              ? `✓ Enrolled (Level ${enrolledLevel || '?'})` 
              : enrollmentStatus === 'pending'
              ? `⏳ Pending (Level ${enrolledLevel || '?'})`
              : '✗ Rejected'}
          </Badge>
        ) : (
          <Button 
            onClick={() => onEnroll(id)} 
            className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
          >
            Enroll Now
          </Button>
        )}
      </div>
    </div>
  );
};

export default CourseCard;
