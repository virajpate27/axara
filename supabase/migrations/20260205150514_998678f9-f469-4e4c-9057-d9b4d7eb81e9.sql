-- Add new columns to exam_registrations table
ALTER TABLE public.exam_registrations
ADD COLUMN IF NOT EXISTS aadhaar_number TEXT,
ADD COLUMN IF NOT EXISTS aadhaar_card_url TEXT,
ADD COLUMN IF NOT EXISTS passport_photo_url TEXT,
ADD COLUMN IF NOT EXISTS signature_url TEXT,
ADD COLUMN IF NOT EXISTS grade_cards_urls TEXT[],
ADD COLUMN IF NOT EXISTS date_of_birth DATE,
ADD COLUMN IF NOT EXISTS permanent_address TEXT,
ADD COLUMN IF NOT EXISTS emergency_contact TEXT;

-- Create enum for inquiry status
DO $$ BEGIN
  CREATE TYPE inquiry_status AS ENUM ('pending', 'replied', 'closed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Add new columns to inquiries table
ALTER TABLE public.inquiries
ADD COLUMN IF NOT EXISTS phone_number TEXT,
ADD COLUMN IF NOT EXISTS status inquiry_status DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS admin_reply TEXT,
ADD COLUMN IF NOT EXISTS replied_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS reference_number TEXT;

-- Create trigger function to generate inquiry reference number
CREATE OR REPLACE FUNCTION public.generate_inquiry_reference()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.reference_number := 'INQ' || TO_CHAR(NOW(), 'YYYYMMDD') || LPAD(FLOOR(RANDOM() * 10000)::TEXT, 4, '0');
  RETURN NEW;
END;
$$;

-- Create trigger for inquiry reference number
DROP TRIGGER IF EXISTS set_inquiry_reference ON public.inquiries;
CREATE TRIGGER set_inquiry_reference
  BEFORE INSERT ON public.inquiries
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_inquiry_reference();

-- Create storage bucket for exam documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'exam-documents',
  'exam-documents',
  false,
  10485760, -- 10MB limit
  ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for exam documents
CREATE POLICY "Users can upload their own exam documents"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'exam-documents' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can view their own exam documents"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'exam-documents' 
  AND (
    auth.uid()::text = (storage.foldername(name))[1]
    OR has_role(auth.uid(), 'admin')
  )
);

CREATE POLICY "Admins can view all exam documents"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'exam-documents' 
  AND has_role(auth.uid(), 'admin')
);

CREATE POLICY "Admins can delete exam documents"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'exam-documents' 
  AND has_role(auth.uid(), 'admin')
);