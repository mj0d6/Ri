-- ============================================================================
-- Rifans (ريفانس الرجال) — Unified Standalone Supabase Database Setup Script
-- Target Supabase Project ID: hknebtncaxtudthfanfd
--
-- Consolidates all 12 SQL migrations from supabase/migrations/ (01 through 12)
-- in exact dependency order with idempotent DDL, strict least-privilege RBAC/RLS,
-- column-integrity guard triggers, document lifecycle immutability, notification
-- architecture, email outbox triggers, private storage bucket, and realtime.
--
-- IMPORTANT SECURITY NOTES:
--   - Contains ZERO legacy data, ZERO seed users, ZERO passwords, ZERO secrets.
--   - Contains ZERO references to external/legacy platform gateways or cron URLs.
--   - Scheduled pg_cron retry job is intentionally left disabled/commented until
--     /api/public/email-dispatch and CRON_SECRET are verified in production.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION 01: Extensions & Core Application Tables
-- Sources: Migration 01 (20261118000001_core_schema.sql)
--          + Migration 04 (20261118000004_otp_attempts_purpose.sql)
--          + Migration 05 (auth_user_id link on app_users)
--          + Migration 07 (request result fields)
--          + Migration 08 (invoices lifecycle fields)
--          + Migration 09 (notifications fields & UUID text default)
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE IF NOT EXISTS public.app_users (
  id TEXT PRIMARY KEY,
  full_name TEXT,
  first_name TEXT,
  middle_name TEXT,
  last_name TEXT,
  email TEXT,
  password_hash TEXT,
  phone TEXT,
  national_id TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  file_number TEXT,
  job_status TEXT,
  salary NUMERIC,
  age TEXT,
  region TEXT,
  city TEXT,
  bank TEXT,
  service_type TEXT,
  products JSONB DEFAULT '[]'::jsonb,
  documents JSONB DEFAULT '[]'::jsonb,
  phone_verified BOOLEAN DEFAULT false,
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure column exists even if table pre-existed from an earlier partial schema
ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_users_email
  ON public.app_users(email) WHERE email IS NOT NULL AND email != '';
CREATE INDEX IF NOT EXISTS idx_app_users_national_id
  ON public.app_users(national_id);

CREATE TABLE IF NOT EXISTS public.requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'general',
  details TEXT DEFAULT '',
  data JSONB DEFAULT '{}'::jsonb,
  files JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  actual_amount NUMERIC,
  result_recorded_at TIMESTAMPTZ,
  result_recorded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migration 07 columns (idempotent on pre-existing table)
ALTER TABLE public.requests
  ADD COLUMN IF NOT EXISTS actual_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS result_recorded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS result_recorded_by TEXT;

COMMENT ON COLUMN public.requests.actual_amount
  IS 'المبلغ الفعلي بعد نجاح الطلب (معفى/مجدول/مُتاح) - يسجله المسؤول فقط';

CREATE INDEX IF NOT EXISTS idx_requests_user_id ON public.requests(user_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON public.requests(status);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  submission_id TEXT,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'system',
  is_read BOOLEAN NOT NULL DEFAULT false,
  target_type TEXT,
  target_id TEXT,
  event TEXT,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migration 09 columns & default (idempotent on pre-existing table)
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS target_type TEXT,
  ADD COLUMN IF NOT EXISTS target_id TEXT,
  ADD COLUMN IF NOT EXISTS event TEXT,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE public.notifications ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON public.notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.contracts (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  type TEXT,
  signature_data TEXT,
  signed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contracts_user_id ON public.contracts(user_id);
CREATE INDEX IF NOT EXISTS idx_contracts_submission_id ON public.contracts(submission_id);

CREATE TABLE IF NOT EXISTS public.request_history (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  comment TEXT,
  changed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_request_history_request_id ON public.request_history(request_id);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  attachment_url TEXT,
  attachment_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_participants ON public.chat_messages(sender_id, receiver_id, created_at);

CREATE TABLE IF NOT EXISTS public.otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL,
  code TEXT NOT NULL,
  user_id TEXT REFERENCES public.app_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  verified BOOLEAN DEFAULT false,
  attempts INTEGER NOT NULL DEFAULT 0,
  purpose TEXT NOT NULL DEFAULT 'register',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Migration 04 columns & index (idempotent on pre-existing table)
ALTER TABLE public.otp_codes
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'register';
CREATE INDEX IF NOT EXISTS idx_otp_codes_lookup ON public.otp_codes(phone, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS public.invoices (
  id TEXT NOT NULL PRIMARY KEY,
  submission_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  type TEXT DEFAULT 'general',
  amount NUMERIC DEFAULT 0,
  percentage NUMERIC DEFAULT 0,
  total_debt NUMERIC DEFAULT 0,
  notes TEXT,
  status TEXT DEFAULT 'pending',
  paid_at TIMESTAMPTZ,
  doc_status TEXT NOT NULL DEFAULT 'active',
  replaced_by TEXT,
  voided_at TIMESTAMPTZ,
  voided_by TEXT,
  void_reason TEXT,
  actual_amount NUMERIC,
  seized_amount NUMERIC,
  current_account_number TEXT,
  bank TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migration 08 columns & partial unique index (idempotent on pre-existing table)
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS doc_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS replaced_by TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS voided_by TEXT,
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS actual_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS seized_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS current_account_number TEXT,
  ADD COLUMN IF NOT EXISTS bank TEXT;

CREATE INDEX IF NOT EXISTS idx_invoices_user_id ON public.invoices(user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_submission_id ON public.invoices(submission_id);
CREATE UNIQUE INDEX IF NOT EXISTS invoices_one_active_per_request
  ON public.invoices(submission_id) WHERE doc_status = 'active';

-- ----------------------------------------------------------------------------
-- SECTION 02: Remaining Application & Internal Tables
-- Sources: Migration 02 (20261118000002_remaining_tables.sql)
--          + Migration 05 (user_roles, app_role enum)
--          + Migration 08 (promissory_notes lifecycle fields & city defaults)
--          + Migration 09 (admin_notifications, admin_notification_states)
--          + Migration 10 (email_events)
--          + Migration 12 (guest_waiver_requests)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.client_reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_name TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5,
  comment TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.webauthn_credentials (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  credential_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  counter BIGINT NOT NULL DEFAULT 0,
  transports JSONB DEFAULT '[]'::jsonb,
  device_name TEXT,
  device_type TEXT,
  backed_up BOOLEAN DEFAULT false,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_webauthn_creds_user_id ON public.webauthn_credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_webauthn_creds_cred_id ON public.webauthn_credentials(credential_id);

CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge TEXT NOT NULL,
  user_id TEXT,
  type TEXT NOT NULL CHECK (type IN ('registration', 'authentication')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '5 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_challenge ON public.webauthn_challenges(challenge);
CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_expires ON public.webauthn_challenges(expires_at);

CREATE TABLE IF NOT EXISTS public.payment_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  client_name TEXT,
  amount_sar NUMERIC NOT NULL DEFAULT 0,
  amount_usd NUMERIC NOT NULL DEFAULT 0,
  exchange_rate NUMERIC NOT NULL DEFAULT 3.75,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_requests_user_id ON public.payment_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_requests_created_at ON public.payment_requests(created_at DESC);

CREATE TABLE IF NOT EXISTS public.open_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB DEFAULT '{}'::jsonb,
  attachments JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_open_requests_user ON public.open_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_open_requests_status ON public.open_requests(status);

CREATE TABLE IF NOT EXISTS public.promissory_notes (
  id TEXT NOT NULL PRIMARY KEY,
  submission_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  contract_id TEXT,
  amount NUMERIC NOT NULL DEFAULT 0,
  amount_in_words TEXT,
  debtor_name TEXT,
  debtor_national_id TEXT,
  issue_city TEXT NOT NULL DEFAULT 'جدة',
  payment_city TEXT NOT NULL DEFAULT 'جدة',
  due_date TEXT NOT NULL DEFAULT 'لدى الإطلاع',
  signature_data TEXT,
  signed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending',
  doc_status TEXT NOT NULL DEFAULT 'active',
  replaced_by TEXT,
  voided_at TIMESTAMPTZ,
  voided_by TEXT,
  void_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migration 08 columns, defaults & partial unique index (idempotent on pre-existing table)
ALTER TABLE public.promissory_notes
  ADD COLUMN IF NOT EXISTS doc_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS replaced_by TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS voided_by TEXT,
  ADD COLUMN IF NOT EXISTS void_reason TEXT;
ALTER TABLE public.promissory_notes ALTER COLUMN issue_city SET DEFAULT 'جدة';
ALTER TABLE public.promissory_notes ALTER COLUMN payment_city SET DEFAULT 'جدة';

CREATE INDEX IF NOT EXISTS idx_promissory_notes_user ON public.promissory_notes(user_id);
CREATE INDEX IF NOT EXISTS idx_promissory_notes_submission ON public.promissory_notes(submission_id);
CREATE UNIQUE INDEX IF NOT EXISTS promissory_notes_one_active_per_request
  ON public.promissory_notes(submission_id) WHERE doc_status = 'active';

CREATE TABLE IF NOT EXISTS public.email_send_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id TEXT,
  template_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'suppressed', 'failed', 'bounced', 'complained', 'dlq')),
  error_message TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_email_send_log_created ON public.email_send_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_send_log_recipient ON public.email_send_log(recipient_email);
CREATE INDEX IF NOT EXISTS idx_email_send_log_message ON public.email_send_log(message_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_send_log_message_sent_unique
  ON public.email_send_log(message_id) WHERE status = 'sent';

CREATE TABLE IF NOT EXISTS public.email_send_state (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  retry_after_until TIMESTAMPTZ,
  batch_size INTEGER NOT NULL DEFAULT 10,
  send_delay_ms INTEGER NOT NULL DEFAULT 200,
  auth_email_ttl_minutes INTEGER NOT NULL DEFAULT 15,
  transactional_email_ttl_minutes INTEGER NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.suppressed_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL CHECK (reason IN ('unsubscribe', 'bounce', 'complaint')),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_suppressed_emails_email ON public.suppressed_emails(email);

CREATE TABLE IF NOT EXISTS public.email_unsubscribe_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_unsubscribe_tokens_token ON public.email_unsubscribe_tokens(token);

-- Migration 05: Roles enum & user_roles RBAC table
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);

-- Migration 09: Admin notifications & per-admin read/archive state
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  submission_id TEXT,
  target_type TEXT,
  target_id TEXT,
  customer_id TEXT REFERENCES public.app_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_notifications_created_idx ON public.admin_notifications(created_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_notification_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL REFERENCES public.admin_notifications(id) ON DELETE CASCADE,
  admin_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  UNIQUE (notification_id, admin_user_id)
);
CREATE INDEX IF NOT EXISTS admin_notification_states_admin_idx ON public.admin_notification_states(admin_user_id);

-- Migration 10: Email events outbox
CREATE TABLE IF NOT EXISTS public.email_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  recipient_role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  UNIQUE (event, entity_id, recipient_role)
);
CREATE INDEX IF NOT EXISTS email_events_pending_idx ON public.email_events(status, created_at);

-- Migration 12: Guest waiver requests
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
CREATE INDEX IF NOT EXISTS guest_waiver_phone_idx ON public.guest_waiver_requests(phone, created_at DESC);

-- Safe projection view of app_users without password_hash (Migration 01)
CREATE OR REPLACE VIEW public.app_users_safe
WITH (security_invoker = true) AS
SELECT id, full_name, first_name, middle_name, last_name, email, phone, national_id, role,
       salary, products, documents, region, city, bank, service_type, file_number, job_status, age,
       created_at, updated_at
FROM public.app_users;

-- ----------------------------------------------------------------------------
-- SECTION 03: Helper Functions (Auth, Password Verification, RBAC & Chat Alias)
-- Sources: Migration 01 (verify_password)
--          + Migration 05 (has_role, is_admin, current_app_user_id, owns_request, verify_password REVOKE)
--          + Migration 06 (is_admin_app_id with literal 'admin' chat alias)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_password(input_password TEXT, stored_hash TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
  SELECT stored_hash = extensions.crypt(input_password, stored_hash);
$$;

REVOKE EXECUTE ON FUNCTION public.verify_password(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_password(TEXT, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin');
$$;

CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.app_users
  WHERE auth_user_id = auth.uid() AND auth.uid() IS NOT NULL
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_app_user_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_app_user_id() TO authenticated, service_role;

-- Includes Migration 06 literal 'admin' routing alias
CREATE OR REPLACE FUNCTION public.is_admin_app_id(_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _id = 'admin' OR EXISTS (
    SELECT 1 FROM public.app_users
    WHERE id = _id AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.owns_request(_request_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.requests
    WHERE id = _request_id AND user_id = public.current_app_user_id()
  );
$$;

-- ----------------------------------------------------------------------------
-- SECTION 04: Guard, Lifecycle, Contract Signing & Notification Functions/Triggers
-- Sources: Migration 05 (guard_app_users, guard_signed_docs)
--          + Migration 07 (guard_request_result)
--          + Migration 08 (validate_doc_status, freeze_issued_invoice, freeze_issued_note)
--          + Migration 09 (guard_notification_update, notify_admins)
--          + Migration 11 (lock_signed_contract, after_contract_signed)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_app_users()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.national_id IS DISTINCT FROM OLD.national_id
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
     OR NEW.file_number IS DISTINCT FROM OLD.file_number
     OR NEW.password_hash IS DISTINCT FROM OLD.password_hash
     OR NEW.phone_verified IS DISTINCT FROM OLD.phone_verified THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_app_users ON public.app_users;
CREATE TRIGGER guard_app_users
  BEFORE UPDATE ON public.app_users
  FOR EACH ROW EXECUTE FUNCTION public.guard_app_users();

CREATE OR REPLACE FUNCTION public.guard_signed_docs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  o JSONB;
  n JSONB;
BEGIN
  IF auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  o := to_jsonb(OLD) - 'signature_data' - 'signed_at' - 'status';
  n := to_jsonb(NEW) - 'signature_data' - 'signed_at' - 'status';
  IF o IS DISTINCT FROM n THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_contracts ON public.contracts;
CREATE TRIGGER guard_contracts
  BEFORE UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.guard_signed_docs();

DROP TRIGGER IF EXISTS guard_notes ON public.promissory_notes;
CREATE TRIGGER guard_notes
  BEFORE UPDATE ON public.promissory_notes
  FOR EACH ROW EXECUTE FUNCTION public.guard_signed_docs();

CREATE OR REPLACE FUNCTION public.guard_request_result()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  is_contract_transition BOOLEAN := (
    pg_trigger_depth() > 1
    AND current_setting('rifans.internal_contract_signed', true) = '1'
    AND OLD.status = 'contract_signature'
    AND NEW.status = 'processing'
  );
  is_customer_draft_or_cancel BOOLEAN := (
    (OLD.status = 'draft' AND NEW.status IN ('pending', 'cancelled'))
    OR (OLD.status = 'pending' AND NEW.status = 'cancelled')
  );
BEGIN
  IF auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF NEW.actual_amount IS DISTINCT FROM OLD.actual_amount
     OR NEW.result_recorded_at IS DISTINCT FROM OLD.result_recorded_at
     OR NEW.result_recorded_by IS DISTINCT FROM OLD.result_recorded_by THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (is_contract_transition OR is_customer_draft_or_cancel) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_request_result ON public.requests;
CREATE TRIGGER guard_request_result
  BEFORE UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_request_result();

CREATE OR REPLACE FUNCTION public.validate_doc_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.doc_status NOT IN ('active', 'voided', 'replaced') THEN
    RAISE EXCEPTION 'invalid doc_status';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS invoices_validate_doc_status ON public.invoices;
CREATE TRIGGER invoices_validate_doc_status
  BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.validate_doc_status();

DROP TRIGGER IF EXISTS notes_validate_doc_status ON public.promissory_notes;
CREATE TRIGGER notes_validate_doc_status
  BEFORE INSERT OR UPDATE ON public.promissory_notes
  FOR EACH ROW EXECUTE FUNCTION public.validate_doc_status();

CREATE OR REPLACE FUNCTION public.freeze_issued_invoice()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.submission_id IS DISTINCT FROM OLD.submission_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.percentage IS DISTINCT FROM OLD.percentage
     OR NEW.total_debt IS DISTINCT FROM OLD.total_debt OR NEW.actual_amount IS DISTINCT FROM OLD.actual_amount
     OR NEW.seized_amount IS DISTINCT FROM OLD.seized_amount
     OR NEW.current_account_number IS DISTINCT FROM OLD.current_account_number
     OR NEW.bank IS DISTINCT FROM OLD.bank OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'issued invoice content cannot be changed; issue a replacement instead';
  END IF;
  IF OLD.doc_status <> 'active' AND NEW.doc_status IS DISTINCT FROM OLD.doc_status THEN
    RAISE EXCEPTION 'voided or replaced invoice cannot be reactivated';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS invoices_freeze_issued ON public.invoices;
CREATE TRIGGER invoices_freeze_issued
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.freeze_issued_invoice();

CREATE OR REPLACE FUNCTION public.freeze_issued_note()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.submission_id IS DISTINCT FROM OLD.submission_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.contract_id IS DISTINCT FROM OLD.contract_id
     OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.amount_in_words IS DISTINCT FROM OLD.amount_in_words
     OR NEW.debtor_name IS DISTINCT FROM OLD.debtor_name OR NEW.debtor_national_id IS DISTINCT FROM OLD.debtor_national_id
     OR NEW.issue_city IS DISTINCT FROM OLD.issue_city OR NEW.payment_city IS DISTINCT FROM OLD.payment_city
     OR NEW.due_date IS DISTINCT FROM OLD.due_date OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'issued note content cannot be changed; issue a replacement instead';
  END IF;
  IF OLD.signed_at IS NOT NULL AND (NEW.signature_data IS DISTINCT FROM OLD.signature_data OR NEW.signed_at IS DISTINCT FROM OLD.signed_at) THEN
    RAISE EXCEPTION 'signed note cannot be changed';
  END IF;
  IF OLD.doc_status <> 'active' AND NEW.doc_status IS DISTINCT FROM OLD.doc_status THEN
    RAISE EXCEPTION 'voided or replaced note cannot be reactivated';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS notes_freeze_issued ON public.promissory_notes;
CREATE TRIGGER notes_freeze_issued
  BEFORE UPDATE ON public.promissory_notes
  FOR EACH ROW EXECUTE FUNCTION public.freeze_issued_note();

CREATE OR REPLACE FUNCTION public.guard_notification_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - 'is_read' - 'archived_at') IS DISTINCT FROM (to_jsonb(OLD) - 'is_read' - 'archived_at') THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_notification_update ON public.notifications;
CREATE TRIGGER guard_notification_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_notification_update();

CREATE OR REPLACE FUNCTION public.notify_admins(p_event TEXT, p_submission_id TEXT DEFAULT NULL, p_target_id TEXT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me TEXT := public.current_app_user_id();
  cust TEXT;
  cname TEXT;
  rtype TEXT;
  t_type TEXT;
  t_id TEXT;
  ttl TEXT;
  msg TEXT;
  ref TEXT;
  new_id UUID;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  IF p_submission_id IS NOT NULL THEN
    SELECT user_id, type INTO cust, rtype FROM public.requests WHERE id = p_submission_id;
    IF cust IS NULL THEN
      SELECT user_id, title INTO cust, rtype FROM public.open_requests WHERE id = p_submission_id;
    END IF;
    IF cust IS NULL OR (cust <> me AND NOT public.is_admin()) THEN
      RAISE EXCEPTION 'not allowed';
    END IF;
  ELSE
    cust := me;
  END IF;
  SELECT COALESCE(NULLIF(full_name, ''), 'غير محدد') INTO cname FROM public.app_users WHERE id = cust;

  IF p_event = 'request_submitted' THEN
    ttl := 'طلب جديد';
    msg := format('قام العميل %s بتقديم طلب جديد من نوع %s رقم %s.', cname, COALESCE(rtype, ''), p_submission_id);
    t_type := 'request';
    t_id := p_submission_id;
  ELSIF p_event = 'documents_submitted' THEN
    ttl := 'تم استلام مستندات من العميل';
    msg := format('قام العميل %s بإرسال المستندات/البيانات المطلوبة للطلب رقم %s.', cname, p_submission_id);
    t_type := CASE WHEN EXISTS (SELECT 1 FROM public.open_requests WHERE id = p_submission_id) THEN 'open_request' ELSE 'request' END;
    t_id := p_submission_id;
  ELSIF p_event = 'contract_signed' THEN
    SELECT id INTO ref FROM public.contracts WHERE submission_id = p_submission_id AND user_id = cust ORDER BY created_at DESC LIMIT 1;
    ttl := 'تم توقيع العقد';
    msg := format('قام العميل %s بتوقيع العقد رقم %s.', cname, COALESCE(ref, p_submission_id));
    t_type := 'contract';
    t_id := COALESCE(ref, p_submission_id);
  ELSIF p_event = 'note_signed' THEN
    SELECT id INTO ref FROM public.promissory_notes WHERE submission_id = p_submission_id AND user_id = cust AND doc_status = 'active' LIMIT 1;
    ttl := 'تم توقيع السند لأمر';
    msg := format('قام العميل %s بتوقيع السند لأمر رقم %s.', cname, COALESCE(ref, p_submission_id));
    t_type := 'promissory_note';
    t_id := COALESCE(ref, p_submission_id);
  ELSIF p_event = 'customer_registered' THEN
    ttl := 'عميل جديد';
    msg := format('أكمل العميل %s بياناته الأساسية.', cname);
    t_type := 'customer';
    t_id := cust;
  ELSE
    RAISE EXCEPTION 'unknown event';
  END IF;

  INSERT INTO public.admin_notifications (event, title, message, submission_id, target_type, target_id, customer_id)
  VALUES (p_event, ttl, msg, p_submission_id, t_type, t_id, cust)
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

REVOKE ALL ON FUNCTION public.notify_admins(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notify_admins(TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.lock_signed_contract()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.signed_at IS NOT NULL AND (NEW.signed_at IS DISTINCT FROM OLD.signed_at OR NEW.signature_data IS DISTINCT FROM OLD.signature_data) THEN
    RAISE EXCEPTION 'contract already signed';
  END IF;
  IF OLD.signed_at IS NULL AND NEW.signed_at IS NOT NULL AND COALESCE(NEW.signature_data, '') = '' THEN
    RAISE EXCEPTION 'signature required';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS lock_signed_contract ON public.contracts;
CREATE TRIGGER lock_signed_contract
  BEFORE UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.lock_signed_contract();

CREATE OR REPLACE FUNCTION public.after_contract_signed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.signed_at IS NULL AND NEW.signed_at IS NOT NULL THEN
    PERFORM set_config('rifans.internal_contract_signed', '1', true);
    UPDATE public.requests
      SET status = 'processing'
      WHERE id = NEW.submission_id AND status = 'contract_signature';
    PERFORM set_config('rifans.internal_contract_signed', '', true);
    INSERT INTO public.request_history (id, request_id, status, comment, changed_by)
      VALUES (
        'H-' || replace(gen_random_uuid()::text, '-', ''),
        NEW.submission_id,
        'processing',
        'تم توقيع العقد ' || NEW.id || ' من العميل',
        NEW.user_id
      );
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('rifans.internal_contract_signed', '', true);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS after_contract_signed ON public.contracts;
CREATE TRIGGER after_contract_signed
  AFTER UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.after_contract_signed();

-- ----------------------------------------------------------------------------
-- SECTION 05: Email Outbox Dispatch & Triggers
-- Sources: Migration 10 (20261118000010_email_events_outbox.sql)
--          + Migration 11 (trg_email_contracts dual recipient ARRAY['admin', 'customer'])
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.email_dispatch_kick()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  dispatch_url TEXT := NULLIF(current_setting('app.email_dispatch_url', true), '');
  cron_token TEXT := NULLIF(current_setting('app.cron_secret', true), '');
  hdrs JSONB := '{"Content-Type":"application/json"}'::jsonb;
BEGIN
  IF dispatch_url IS NULL THEN
    RETURN;
  END IF;
  IF cron_token IS NOT NULL THEN
    hdrs := hdrs || jsonb_build_object('Authorization', 'Bearer ' || cron_token);
  END IF;
  PERFORM net.http_post(
    url := dispatch_url,
    headers := hdrs,
    body := '{}'::jsonb
  );
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.enqueue_email(p_event TEXT, p_entity TEXT, p_roles TEXT[])
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r TEXT;
  n INT := 0;
  c INT;
BEGIN
  FOREACH r IN ARRAY p_roles LOOP
    INSERT INTO public.email_events (event, entity_id, recipient_role)
    VALUES (p_event, p_entity, r)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS c = ROW_COUNT;
    n := n + c;
  END LOOP;
  IF n > 0 THEN
    PERFORM public.email_dispatch_kick();
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

REVOKE EXECUTE ON FUNCTION public.enqueue_email(TEXT, TEXT, TEXT[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.email_dispatch_kick() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_email_requests()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.enqueue_email('request_created', NEW.id, ARRAY['customer', 'admin']);
  ELSIF NEW.status IS DISTINCT FROM OLD.status
        AND NEW.status IN ('under_review', 'processing', 'awaiting_documents', 'approved', 'rejected', 'completed') THEN
    PERFORM public.enqueue_email(
      'request_status_' || NEW.status,
      NEW.id || ':' || (
        SELECT count(*) FROM public.email_events
        WHERE event = 'request_status_' || NEW.status AND entity_id LIKE NEW.id || ':%'
      ),
      ARRAY['customer']
    );
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS email_requests ON public.requests;
CREATE TRIGGER email_requests
  AFTER INSERT OR UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.trg_email_requests();

-- Uses Migration 11 final logic: notifies both admin and customer on contract_signed
CREATE OR REPLACE FUNCTION public.trg_email_contracts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.enqueue_email('contract_issued', NEW.id, ARRAY['customer']);
    IF NEW.signed_at IS NOT NULL THEN
      PERFORM public.enqueue_email('contract_signed', NEW.id, ARRAY['admin', 'customer']);
    END IF;
  ELSIF OLD.signed_at IS NULL AND NEW.signed_at IS NOT NULL THEN
    PERFORM public.enqueue_email('contract_signed', NEW.id, ARRAY['admin', 'customer']);
  END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS email_contracts ON public.contracts;
CREATE TRIGGER email_contracts
  AFTER INSERT OR UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.trg_email_contracts();

CREATE OR REPLACE FUNCTION public.trg_email_notes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.enqueue_email('promissory_issued', NEW.id, ARRAY['customer']);
  ELSIF OLD.signed_at IS NULL AND NEW.signed_at IS NOT NULL THEN
    PERFORM public.enqueue_email('promissory_signed', NEW.id, ARRAY['admin']);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS email_notes ON public.promissory_notes;
CREATE TRIGGER email_notes
  AFTER INSERT OR UPDATE ON public.promissory_notes
  FOR EACH ROW EXECUTE FUNCTION public.trg_email_notes();

CREATE OR REPLACE FUNCTION public.trg_email_invoices()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.enqueue_email('invoice_issued', NEW.id, ARRAY['customer']);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS email_invoices ON public.invoices;
CREATE TRIGGER email_invoices
  AFTER INSERT ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.trg_email_invoices();

CREATE OR REPLACE FUNCTION public.trg_email_open_requests()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.submitted_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.submitted_at IS DISTINCT FROM NEW.submitted_at) THEN
    PERFORM public.enqueue_email(
      'documents_submitted',
      NEW.id || ':' || extract(epoch FROM NEW.submitted_at)::bigint,
      ARRAY['admin']
    );
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS email_open_requests ON public.open_requests;
CREATE TRIGGER email_open_requests
  AFTER INSERT OR UPDATE ON public.open_requests
  FOR EACH ROW EXECUTE FUNCTION public.trg_email_open_requests();

CREATE OR REPLACE FUNCTION public.trg_email_app_users()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.role, '') <> 'admin'
     AND COALESCE(NEW.full_name, '') <> ''
     AND COALESCE(NEW.phone, '') <> ''
     AND COALESCE(NEW.national_id, '') <> ''
     AND COALESCE(NEW.email, '') <> ''
     AND NEW.auth_user_id IS NOT NULL THEN
    PERFORM public.enqueue_email('customer_registered', NEW.id, ARRAY['customer', 'admin']);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS email_app_users ON public.app_users;
CREATE TRIGGER email_app_users
  AFTER INSERT OR UPDATE ON public.app_users
  FOR EACH ROW EXECUTE FUNCTION public.trg_email_app_users();

-- ----------------------------------------------------------------------------
-- SECTION 06: Least-Privilege Grants & Row Level Security (All 23 Tables)
-- Sources: Migrations 01, 02, 05, 09, 10, 12
-- ----------------------------------------------------------------------------
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webauthn_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webauthn_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.open_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promissory_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_send_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_send_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppressed_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_unsubscribe_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notification_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guest_waiver_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

GRANT SELECT ON public.client_reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.app_users, public.requests, public.request_history, public.notifications,
  public.contracts, public.invoices, public.promissory_notes, public.payment_requests,
  public.open_requests, public.chat_messages, public.client_reviews
  TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT SELECT ON public.admin_notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.admin_notification_states TO authenticated;
GRANT SELECT, UPDATE ON public.guest_waiver_requests TO authenticated;

-- RLS Policies: user_roles
DROP POLICY IF EXISTS "Users read own roles" ON public.user_roles;
CREATE POLICY "Users read own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- RLS Policies: app_users
DROP POLICY IF EXISTS "own or admin read" ON public.app_users;
CREATE POLICY "own or admin read"
  ON public.app_users FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "own or admin update" ON public.app_users;
CREATE POLICY "own or admin update"
  ON public.app_users FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid() OR public.is_admin())
  WITH CHECK (auth_user_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "admin insert" ON public.app_users;
CREATE POLICY "admin insert"
  ON public.app_users FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.app_users;
CREATE POLICY "admin delete"
  ON public.app_users FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: requests
DROP POLICY IF EXISTS "own or admin read" ON public.requests;
CREATE POLICY "own or admin read"
  ON public.requests FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "own or admin insert" ON public.requests;
CREATE POLICY "own or admin insert"
  ON public.requests FOR INSERT TO authenticated
  WITH CHECK (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "own or admin update" ON public.requests;
CREATE POLICY "own or admin update"
  ON public.requests FOR UPDATE TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.requests;
CREATE POLICY "admin delete"
  ON public.requests FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: request_history
DROP POLICY IF EXISTS "own or admin read" ON public.request_history;
CREATE POLICY "own or admin read"
  ON public.request_history FOR SELECT TO authenticated
  USING (public.owns_request(request_id) OR public.is_admin());
DROP POLICY IF EXISTS "own or admin insert" ON public.request_history;
CREATE POLICY "own or admin insert"
  ON public.request_history FOR INSERT TO authenticated
  WITH CHECK (public.owns_request(request_id) OR public.is_admin());
DROP POLICY IF EXISTS "admin update" ON public.request_history;
CREATE POLICY "admin update"
  ON public.request_history FOR UPDATE TO authenticated
  USING (public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.request_history;
CREATE POLICY "admin delete"
  ON public.request_history FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: notifications
DROP POLICY IF EXISTS "own or admin read" ON public.notifications;
CREATE POLICY "own or admin read"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "own, to admin, or admin insert" ON public.notifications;
CREATE POLICY "own, to admin, or admin insert"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (
    public.current_app_user_id() IS NOT NULL
    AND (
      user_id = public.current_app_user_id()
      OR public.is_admin_app_id(user_id)
      OR public.is_admin()
    )
  );
DROP POLICY IF EXISTS "own or admin update" ON public.notifications;
CREATE POLICY "own or admin update"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.notifications;
CREATE POLICY "admin delete"
  ON public.notifications FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: contracts
DROP POLICY IF EXISTS "own or admin read" ON public.contracts;
CREATE POLICY "own or admin read"
  ON public.contracts FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "own or admin insert" ON public.contracts;
CREATE POLICY "own or admin insert"
  ON public.contracts FOR INSERT TO authenticated
  WITH CHECK (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "own or admin update" ON public.contracts;
CREATE POLICY "own or admin update"
  ON public.contracts FOR UPDATE TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.contracts;
CREATE POLICY "admin delete"
  ON public.contracts FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: promissory_notes
DROP POLICY IF EXISTS "own or admin read" ON public.promissory_notes;
CREATE POLICY "own or admin read"
  ON public.promissory_notes FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin insert" ON public.promissory_notes;
CREATE POLICY "admin insert"
  ON public.promissory_notes FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "own or admin update" ON public.promissory_notes;
CREATE POLICY "own or admin update"
  ON public.promissory_notes FOR UPDATE TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.promissory_notes;
CREATE POLICY "admin delete"
  ON public.promissory_notes FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: invoices
DROP POLICY IF EXISTS "own or admin read" ON public.invoices;
CREATE POLICY "own or admin read"
  ON public.invoices FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin insert" ON public.invoices;
CREATE POLICY "admin insert"
  ON public.invoices FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admin update" ON public.invoices;
CREATE POLICY "admin update"
  ON public.invoices FOR UPDATE TO authenticated
  USING (public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.invoices;
CREATE POLICY "admin delete"
  ON public.invoices FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: payment_requests
DROP POLICY IF EXISTS "own or admin read" ON public.payment_requests;
CREATE POLICY "own or admin read"
  ON public.payment_requests FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin insert" ON public.payment_requests;
CREATE POLICY "admin insert"
  ON public.payment_requests FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admin update" ON public.payment_requests;
CREATE POLICY "admin update"
  ON public.payment_requests FOR UPDATE TO authenticated
  USING (public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.payment_requests;
CREATE POLICY "admin delete"
  ON public.payment_requests FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: open_requests
DROP POLICY IF EXISTS "own or admin read" ON public.open_requests;
CREATE POLICY "own or admin read"
  ON public.open_requests FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin insert" ON public.open_requests;
CREATE POLICY "admin insert"
  ON public.open_requests FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "own or admin update" ON public.open_requests;
CREATE POLICY "own or admin update"
  ON public.open_requests FOR UPDATE TO authenticated
  USING (user_id = public.current_app_user_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.open_requests;
CREATE POLICY "admin delete"
  ON public.open_requests FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: chat_messages
DROP POLICY IF EXISTS "participant or admin read" ON public.chat_messages;
CREATE POLICY "participant or admin read"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (sender_id = public.current_app_user_id() OR receiver_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "send as self" ON public.chat_messages;
CREATE POLICY "send as self"
  ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (sender_id = public.current_app_user_id() AND public.is_admin_app_id(receiver_id)));
DROP POLICY IF EXISTS "receiver or admin update" ON public.chat_messages;
CREATE POLICY "receiver or admin update"
  ON public.chat_messages FOR UPDATE TO authenticated
  USING (receiver_id = public.current_app_user_id() OR public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.chat_messages;
CREATE POLICY "admin delete"
  ON public.chat_messages FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: client_reviews
DROP POLICY IF EXISTS "published read" ON public.client_reviews;
CREATE POLICY "published read"
  ON public.client_reviews FOR SELECT TO anon, authenticated
  USING (is_published = true OR public.is_admin());
DROP POLICY IF EXISTS "signed-in insert unpublished" ON public.client_reviews;
CREATE POLICY "signed-in insert unpublished"
  ON public.client_reviews FOR INSERT TO authenticated
  WITH CHECK (public.current_app_user_id() IS NOT NULL AND (is_published = false OR public.is_admin()));
DROP POLICY IF EXISTS "admin update" ON public.client_reviews;
CREATE POLICY "admin update"
  ON public.client_reviews FOR UPDATE TO authenticated
  USING (public.is_admin());
DROP POLICY IF EXISTS "admin delete" ON public.client_reviews;
CREATE POLICY "admin delete"
  ON public.client_reviews FOR DELETE TO authenticated
  USING (public.is_admin());

-- RLS Policies: admin_notifications & admin_notification_states (Migration 09)
DROP POLICY IF EXISTS "admins read" ON public.admin_notifications;
CREATE POLICY "admins read"
  ON public.admin_notifications FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "own state read" ON public.admin_notification_states;
CREATE POLICY "own state read"
  ON public.admin_notification_states FOR SELECT TO authenticated
  USING (public.is_admin() AND admin_user_id = auth.uid());
DROP POLICY IF EXISTS "own state insert" ON public.admin_notification_states;
CREATE POLICY "own state insert"
  ON public.admin_notification_states FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() AND admin_user_id = auth.uid());
DROP POLICY IF EXISTS "own state update" ON public.admin_notification_states;
CREATE POLICY "own state update"
  ON public.admin_notification_states FOR UPDATE TO authenticated
  USING (public.is_admin() AND admin_user_id = auth.uid())
  WITH CHECK (public.is_admin() AND admin_user_id = auth.uid());

-- RLS Policies: guest_waiver_requests (Migration 12)
DROP POLICY IF EXISTS "admins read guest waivers" ON public.guest_waiver_requests;
CREATE POLICY "admins read guest waivers"
  ON public.guest_waiver_requests FOR SELECT TO authenticated
  USING (public.is_admin());
DROP POLICY IF EXISTS "admins update guest waivers" ON public.guest_waiver_requests;
CREATE POLICY "admins update guest waivers"
  ON public.guest_waiver_requests FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- RLS Policies: Internal server-only tables (service_role only; zero anon/authenticated policies)
DROP POLICY IF EXISTS "service_role only on otp_codes" ON public.otp_codes;
CREATE POLICY "service_role only on otp_codes"
  ON public.otp_codes FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role only on webauthn_credentials" ON public.webauthn_credentials;
CREATE POLICY "service_role only on webauthn_credentials"
  ON public.webauthn_credentials FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role only on webauthn_challenges" ON public.webauthn_challenges;
CREATE POLICY "service_role only on webauthn_challenges"
  ON public.webauthn_challenges FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role only on email_send_log" ON public.email_send_log;
CREATE POLICY "service_role only on email_send_log"
  ON public.email_send_log FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role only on email_send_state" ON public.email_send_state;
CREATE POLICY "service_role only on email_send_state"
  ON public.email_send_state FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role only on suppressed_emails" ON public.suppressed_emails;
CREATE POLICY "service_role only on suppressed_emails"
  ON public.suppressed_emails FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role only on email_unsubscribe_tokens" ON public.email_unsubscribe_tokens;
CREATE POLICY "service_role only on email_unsubscribe_tokens"
  ON public.email_unsubscribe_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role only on email_events" ON public.email_events;
CREATE POLICY "service_role only on email_events"
  ON public.email_events FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- SECTION 07: Private Storage Bucket & Realtime Publication
-- Sources: Migration 01, Migration 03, Migration 09
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('uploads', 'uploads', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Ensure no direct anonymous/public policies exist on storage.objects for uploads
DROP POLICY IF EXISTS "Anyone can view uploads" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload files to uploads" ON storage.objects;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.invoices;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notifications;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notification_states;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Additional tables subscribed via postgres_changes in CustomerDashboard & PaymentRequests (protected by per-user RLS)
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.contracts;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.promissory_notes;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.open_requests;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.requests;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_requests;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- SECTION 08: Optional Post-Verification Cron Job (Intentionally Disabled)
-- Source: Migration 10
-- ----------------------------------------------------------------------------
-- Enable pg_cron and schedule only AFTER testing /api/public/email-dispatch with CRON_SECRET
-- and setting app.email_dispatch_url & app.cron_secret via PostgreSQL custom GUCs if desired:
--   CREATE EXTENSION IF NOT EXISTS pg_cron;
--   SELECT cron.schedule(
--     'rifans-email-retry',
--     '0 * * * *',
--     $$SELECT public.email_dispatch_kick() WHERE EXISTS (SELECT 1 FROM public.email_events WHERE status IN ('pending','failed') AND attempts < 5)$$
--   );
