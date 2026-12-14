-- Drop the overly permissive policy and create a more restrictive one
DROP POLICY IF EXISTS "Anyone can submit inquiry" ON public.inquiries;

-- Create a policy that still allows public inserts but is more explicit
CREATE POLICY "Public can submit inquiries"
ON public.inquiries
FOR INSERT
TO anon, authenticated
WITH CHECK (
  name IS NOT NULL AND 
  email IS NOT NULL AND 
  message IS NOT NULL AND
  char_length(name) <= 200 AND
  char_length(email) <= 200 AND
  char_length(message) <= 2000
);