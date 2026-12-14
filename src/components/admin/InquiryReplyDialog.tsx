import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogFooter,
  DialogTrigger 
} from '@/components/ui/dialog';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { MessageSquare, Loader2, Send, Mail } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';

interface Inquiry {
  id: string;
  name: string;
  email: string;
  phone_number?: string | null;
  message: string;
  status?: string;
  admin_reply?: string | null;
  reference_number?: string | null;
}

interface InquiryReplyDialogProps {
  inquiry: Inquiry;
  onSuccess: () => void;
}

const InquiryReplyDialog = ({ inquiry, onSuccess }: InquiryReplyDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reply, setReply] = useState(inquiry.admin_reply || '');
  const [status, setStatus] = useState(inquiry.status || 'pending');
  const [sendEmail, setSendEmail] = useState(true);

  const handleSubmit = async () => {
    if (!reply.trim()) {
      toast.error('Please enter a reply message');
      return;
    }

    setIsSubmitting(true);

    try {
      if (sendEmail) {
        // Send email via edge function
        const { data, error } = await supabase.functions.invoke('send-inquiry-reply', {
          body: {
            inquiryId: inquiry.id,
            reply: reply,
            status: status,
          },
        });

        if (error) {
          console.error('Edge function error:', error);
          toast.error('Failed to send reply email');
          setIsSubmitting(false);
          return;
        }

        if (data?.emailError) {
          toast.warning(`Reply saved, but email failed: ${data.emailError}`);
        } else {
          toast.success('Reply sent successfully via email!');
        }
      } else {
        // Just save the reply without sending email
        const { error } = await supabase
          .from('inquiries')
          .update({
            admin_reply: reply,
            status: status as 'pending' | 'replied' | 'closed',
            replied_at: new Date().toISOString(),
            is_read: true,
          })
          .eq('id', inquiry.id);

        if (error) {
          toast.error('Failed to save reply');
          setIsSubmitting(false);
          return;
        }

        toast.success('Reply saved successfully');
      }

      setIsOpen(false);
      onSuccess();
    } catch (error) {
      console.error('Error:', error);
      toast.error('An error occurred');
    }

    setIsSubmitting(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <MessageSquare className="w-4 h-4" />
          Reply
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reply to Inquiry</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Original Inquiry */}
          <div className="bg-muted/50 p-4 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium">{inquiry.name}</span>
              {inquiry.reference_number && (
                <span className="text-xs text-muted-foreground font-mono">
                  {inquiry.reference_number}
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground mb-2">{inquiry.email}</p>
            {inquiry.phone_number && (
              <p className="text-sm text-muted-foreground mb-2">
                Phone: {inquiry.phone_number}
              </p>
            )}
            <p className="text-sm">{inquiry.message}</p>
          </div>

          {/* Reply Textarea */}
          <div className="space-y-2">
            <Label htmlFor="reply">Your Reply</Label>
            <Textarea
              id="reply"
              placeholder="Type your reply here..."
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={5}
            />
          </div>

          {/* Status Selection */}
          <div className="space-y-2">
            <Label htmlFor="status">Inquiry Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="replied">Replied</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Send Email Checkbox */}
          <div className="flex items-center space-x-2">
            <Checkbox 
              id="sendEmail" 
              checked={sendEmail} 
              onCheckedChange={(checked) => setSendEmail(checked === true)}
            />
            <label
              htmlFor="sendEmail"
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 flex items-center gap-2"
            >
              <Mail className="w-4 h-4" />
              Send reply via email to {inquiry.email}
            </label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={isSubmitting}
            className="bg-accent text-accent-foreground gap-2"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {sendEmail ? 'Send Reply' : 'Save Reply'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default InquiryReplyDialog;
