-- 04: OTP attempts tracking and purpose columns
ALTER TABLE public.otp_codes
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'register';

CREATE INDEX IF NOT EXISTS idx_otp_codes_lookup
  ON public.otp_codes (phone, purpose, created_at DESC);
