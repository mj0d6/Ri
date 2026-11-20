-- 10: Email events outbox and database triggers (no hardcoded legacy URLs; cron disabled until tested)
CREATE EXTENSION IF NOT EXISTS pg_net;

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

GRANT ALL ON public.email_events TO service_role;
ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role only on email_events"
  ON public.email_events FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS email_events_pending_idx ON public.email_events (status, created_at);

-- Dispatches queued emails only when app.email_dispatch_url is explicitly configured.
-- Uses optional app.cron_secret (Bearer token) to authenticate against /api/public/email-dispatch.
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

CREATE OR REPLACE FUNCTION public.trg_email_contracts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.enqueue_email('contract_issued', NEW.id, ARRAY['customer']);
    IF NEW.signed_at IS NOT NULL THEN
      PERFORM public.enqueue_email('contract_signed', NEW.id, ARRAY['admin']);
    END IF;
  ELSIF OLD.signed_at IS NULL AND NEW.signed_at IS NOT NULL THEN
    PERFORM public.enqueue_email('contract_signed', NEW.id, ARRAY['admin']);
  END IF;
  RETURN NEW;
END $$;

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

REVOKE EXECUTE ON FUNCTION public.enqueue_email(TEXT, TEXT, TEXT[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.email_dispatch_kick() FROM PUBLIC, anon, authenticated;

-- IMPORTANT: Scheduled cron job is intentionally NOT activated here.
-- Enable pg_cron and schedule only AFTER testing /api/public/email-dispatch with CRON_SECRET:
--   CREATE EXTENSION IF NOT EXISTS pg_cron;
--   SELECT cron.schedule(
--     'rifans-email-retry',
--     '0 * * * *',
--     $$SELECT public.email_dispatch_kick() WHERE EXISTS (SELECT 1 FROM public.email_events WHERE status IN ('pending','failed') AND attempts < 5)$$
--   );
