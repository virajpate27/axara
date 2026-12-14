CREATE TABLE IF NOT EXISTS public.signup_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  otp_code TEXT NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT signup_otps_email_length CHECK (char_length(email) <= 255),
  CONSTRAINT signup_otps_code_format CHECK (otp_code ~ '^[0-9]{6}$'),
  CONSTRAINT signup_otps_attempts_range CHECK (attempts >= 0 AND attempts <= 3)
);

CREATE UNIQUE INDEX IF NOT EXISTS signup_otps_email_key ON public.signup_otps (email);
CREATE INDEX IF NOT EXISTS signup_otps_expires_at_idx ON public.signup_otps (expires_at);

ALTER TABLE public.signup_otps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No direct access to signup otps"
ON public.signup_otps
FOR ALL
TO public
USING (false)
WITH CHECK (false);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'update_updated_at_column'
      AND pg_function_is_visible(oid)
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_trigger
      WHERE tgname = 'update_signup_otps_updated_at'
    ) THEN
      CREATE TRIGGER update_signup_otps_updated_at
      BEFORE UPDATE ON public.signup_otps
      FOR EACH ROW
      EXECUTE FUNCTION public.update_updated_at_column();
    END IF;
  END IF;
END $$;