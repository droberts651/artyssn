-- Persistent, in-dashboard record of system-generated notifications that used
-- to be email-only (contact form messages, dispute alerts) — so they're
-- visible even if a forwarding rule misfires or an email gets spam-filtered.
-- Tagged by `type` so the admin can tell at a glance what generated it.

CREATE TABLE IF NOT EXISTS public.admin_inbox (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type       TEXT NOT NULL CHECK (type IN (
               'contact_form',  -- submission via the public contact form
               'dispute'        -- Stripe chargeback opened/closed
             )),
  subject    TEXT NOT NULL,
  from_name  TEXT,
  from_email TEXT,
  body       TEXT,
  metadata   JSONB,             -- type-specific extra fields (e.g. dispute dashboard URL)
  is_read    BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_inbox_created_at_idx ON public.admin_inbox(created_at DESC);
CREATE INDEX IF NOT EXISTS admin_inbox_type_idx        ON public.admin_inbox(type);
CREATE INDEX IF NOT EXISTS admin_inbox_is_read_idx      ON public.admin_inbox(is_read);

ALTER TABLE public.admin_inbox ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages admin inbox" ON public.admin_inbox
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

COMMENT ON TABLE public.admin_inbox IS
  'System-generated admin notifications (contact form, dispute alerts) kept
   in-app as a reliable backup to email delivery. Rows are also emailed to
   every admin profile at insert time by the functions that write here.';
