-- 12: Guest waiver requests table and admin-only RLS policies
CREATE TABLE IF NOT EXISTS public.guest_waiver_requests (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  national_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  region TEXT NOT NULL,
  city TEXT NOT NULL,
  age INTEGER NOT NULL,
  job_status TEXT NOT NULL,
  bank TEXT NOT NULL,
  products JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC NOT NULL DEFAULT 0,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE ON public.guest_waiver_requests TO authenticated;
GRANT ALL ON public.guest_waiver_requests TO service_role;
ALTER TABLE public.guest_waiver_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins read guest waivers"
  ON public.guest_waiver_requests FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "admins update guest waivers"
  ON public.guest_waiver_requests FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS guest_waiver_phone_idx
  ON public.guest_waiver_requests (phone, created_at DESC);
