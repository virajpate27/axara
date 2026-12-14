import { useState, useRef, useMemo } from 'react';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Upload, X, FileText, Image, Check, Eye } from 'lucide-react';

interface FileUploadFieldProps {
  id: string;
  label: string;
  accept: string;
  required?: boolean;
  multiple?: boolean;
  value: File[];
  onChange: (files: File[]) => void;
  error?: string;
  maxSize?: number; // in MB
}

const FileUploadField = ({
  id,
  label,
  accept,
  required = false,
  multiple = false,
  value,
  onChange,
  error,
  maxSize: maxSizeProp,
}: FileUploadFieldProps) => {
  const { get } = useSiteSettings();
  const maxSize = maxSizeProp ?? get<number>('uploads.exam_max_mb', 5);
  const [isDragging, setIsDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    handleFiles(files);
  };

  const handleFiles = (files: File[]) => {
    const validFiles = files.filter(file => {
      const sizeValid = file.size <= maxSize * 1024 * 1024;
      if (!sizeValid) {
        return false;
      }
      return true;
    });

    if (multiple) {
      onChange([...value, ...validFiles]);
    } else {
      onChange(validFiles.slice(0, 1));
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFiles(Array.from(e.target.files));
    }
  };

  const removeFile = (index: number) => {
    const newFiles = [...value];
    newFiles.splice(index, 1);
    onChange(newFiles);
  };

  const getFileIcon = (file: File) => {
    if (file.type.startsWith('image/')) {
      return <Image className="w-4 h-4 text-accent" />;
    }
    return <FileText className="w-4 h-4 text-accent" />;
  };

  const openPreview = (file: File) => {
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  };

  const closePreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  // Generate thumbnail for image files
  const thumbnails = useMemo(() => {
    return value.map(file => {
      if (file.type.startsWith('image/')) {
        return URL.createObjectURL(file);
      }
      return null;
    });
  }, [value]);

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      
      <div
        className={`border-2 border-dashed rounded-lg p-4 transition-colors cursor-pointer ${
          isDragging 
            ? 'border-accent bg-accent/5' 
            : error 
              ? 'border-destructive bg-destructive/5' 
              : 'border-border hover:border-accent/50'
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleInputChange}
          className="hidden"
        />
        
        <div className="text-center">
          <Upload className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground">
            Drag & drop or <span className="text-accent">browse</span>
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Max {maxSize}MB • {accept.replace(/\./g, '').toUpperCase()}
          </p>
        </div>
      </div>

      {value.length > 0 && (
        <div className="space-y-2 mt-2">
          {value.map((file, index) => (
            <div key={index}>
              <div className="flex items-center justify-between p-2 bg-muted/50 rounded-lg">
                <div className="flex items-center gap-2 min-w-0">
                  {thumbnails[index] ? (
                    <img src={thumbnails[index]!} alt="Preview" className="w-8 h-8 rounded object-cover flex-shrink-0" />
                  ) : (
                    getFileIcon(file)
                  )}
                  <span className="text-sm truncate">{file.name}</span>
                  <Check className="w-4 h-4 text-accent flex-shrink-0" />
                </div>
                <div className="flex items-center gap-1">
                  {file.type.startsWith('image/') && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        openPreview(file);
                      }}
                      title="Preview"
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFile(index);
                    }}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {/* Image Preview Modal */}
      {previewUrl && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={closePreview}>
          <div className="relative max-w-2xl max-h-[80vh]" onClick={e => e.stopPropagation()}>
            <img src={previewUrl} alt="Preview" className="max-w-full max-h-[80vh] rounded-lg object-contain" />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="absolute top-2 right-2"
              onClick={closePreview}
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FileUploadField;
