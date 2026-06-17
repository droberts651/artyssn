-- =====================================================================
-- DOCUMENT remaining undocumented table: rate_limit_log
--
-- rate_limit_log is a dashboard-created table with RLS enabled and
-- zero policies (intentional default-deny — service-role-only access,
-- same pattern as rate_limit_events which is documented in the
-- baseline migration). The table uses a BIGSERIAL PK.
-- =====================================================================


-- ── rate_limit_log ────────────────────────────────────────────────────
-- Secondary rate-limit audit log. Accessed only via SECURITY DEFINER
-- functions using the service role; never exposed via PostgREST to
-- user-facing clients. RLS on + no policies = default-deny for all
-- PostgREST roles. This is intentional.
CREATE TABLE IF NOT EXISTS public.rate_limit_log (
  id          BIGSERIAL   PRIMARY KEY,
  identifier  TEXT        NOT NULL,
  endpoint    TEXT        NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limit_log_lookup_idx
  ON public.rate_limit_log (identifier, endpoint, created_at);

-- Service role only — never exposed via PostgREST.
ALTER TABLE public.rate_limit_log ENABLE ROW LEVEL SECURITY;
-- (no SELECT/INSERT policies intentional — service_role only via SECURITY DEFINER)
