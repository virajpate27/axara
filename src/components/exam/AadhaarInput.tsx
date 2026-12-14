import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Lock } from 'lucide-react';

interface AadhaarInputProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
}

const AadhaarInput = ({ value, onChange, error, disabled = false }: AadhaarInputProps) => {
  const formatAadhaar = (input: string) => {
    // Remove all non-digits
    const digits = input.replace(/\D/g, '');
    // Limit to 12 digits
    const limited = digits.slice(0, 12);
    // Format as XXXX XXXX XXXX
    const parts = [];
    for (let i = 0; i < limited.length; i += 4) {
      parts.push(limited.slice(i, i + 4));
    }
    return parts.join(' ');
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const formatted = formatAadhaar(e.target.value);
    onChange(formatted);
  };

  const isValid = value.replace(/\s/g, '').length === 12;

  return (
    <div className="space-y-2">
      <Label htmlFor="aadhaar" className="flex items-center gap-2">
        Aadhaar Card Number <span className="text-destructive">*</span>
        {disabled && <Lock className="w-3 h-3 text-muted-foreground" />}
      </Label>
      <Input
        id="aadhaar"
        type="text"
        placeholder="XXXX XXXX XXXX"
        value={value}
        onChange={handleChange}
        maxLength={14} // 12 digits + 2 spaces
        className={`${error ? 'border-destructive' : isValid ? 'border-accent' : ''} ${disabled ? 'bg-muted cursor-not-allowed' : ''}`}
        disabled={disabled}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!error && value && !isValid && (
        <p className="text-sm text-muted-foreground">
          Enter 12-digit Aadhaar number
        </p>
      )}
    </div>
  );
};

export default AadhaarInput;
