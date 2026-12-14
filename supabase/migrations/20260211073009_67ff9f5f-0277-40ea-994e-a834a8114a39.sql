
-- Add personal detail columns to profiles table for permanent storage
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS aadhaar_number text,
  ADD COLUMN IF NOT EXISTS date_of_birth date,
  ADD COLUMN IF NOT EXISTS permanent_address text,
  ADD COLUMN IF NOT EXISTS alternate_mobile text,
  ADD COLUMN IF NOT EXISTS passport_photo_url text,
  ADD COLUMN IF NOT EXISTS signature_url text;

-- Add unique constraint on aadhaar_number to prevent duplicates
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_aadhaar_number 
  ON public.profiles (aadhaar_number) 
  WHERE aadhaar_number IS NOT NULL;
