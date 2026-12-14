import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { Eye, Download, FileText, Image, ExternalLink, Loader2 } from 'lucide-react';

interface DocumentViewerProps {
  url: string | null;
  label: string;
  userId?: string;
}

const DocumentViewer = ({ url, label, userId }: DocumentViewerProps) => {
  const [isLoading, setIsLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  if (!url) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground text-sm">
        <FileText className="w-4 h-4" />
        <span>No {label}</span>
      </div>
    );
  }

  const isImage = url.match(/\.(jpg|jpeg|png|gif|webp)$/i);
  const isPdf = url.match(/\.pdf$/i);

  const getSignedUrl = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.storage
        .from('exam-documents')
        .createSignedUrl(url, 3600); // 1 hour expiry

      if (error) throw error;
      return data.signedUrl;
    } catch (error) {
      console.error('Error getting signed URL:', error);
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const handlePreview = async () => {
    const signedUrl = await getSignedUrl();
    if (signedUrl) {
      setPreviewUrl(signedUrl);
      setIsOpen(true);
    }
  };

  const handleDownload = async () => {
    const signedUrl = await getSignedUrl();
    if (signedUrl) {
      window.open(signedUrl, '_blank');
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1 text-sm">
        {isImage ? (
          <Image className="w-4 h-4 text-accent" />
        ) : (
          <FileText className="w-4 h-4 text-accent" />
        )}
        <span className="text-muted-foreground">{label}</span>
      </div>
      
      <div className="flex gap-1">
        {isImage && (
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handlePreview}
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl">
              <DialogHeader>
                <DialogTitle>{label}</DialogTitle>
              </DialogHeader>
              {previewUrl && (
                <img 
                  src={previewUrl} 
                  alt={label} 
                  className="w-full h-auto rounded-lg"
                />
              )}
            </DialogContent>
          </Dialog>
        )}
        
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={handleDownload}
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
        </Button>
      </div>
    </div>
  );
};

export default DocumentViewer;
