-- =====================================================================
-- BASELINE SCHEMA
-- Captures the core tables and functions that were created via the
-- Supabase dashboard before migrations were established. Use
-- CREATE … IF NOT EXISTS / ADD COLUMN IF NOT EXISTS throughout so
-- this file is idempotent and safe to run against a DB that already
-- has these objects.
--
-- Tables: profiles, orders, cart_reservations,
--         feedback_submissions, return_requests
-- Functions: reserve_cart_items, check_rate_limit
--
-- Security notes (confirmed via live-DB probing 2026-06-17):
--   • profiles.email does NOT exist — emails live in auth.users only,
--     not accessible via PostgREST under any circumstances. Safe.
--   • orders SELECT was found to be open to anonymous (unauthenticated)
--     callers, exposing every customer's shipping_address, total_amount,
--     and user_id. The correct policies below restrict access to the
--     order owner, the artist on the order, and admins.
--   • orders UPDATE appeared restricted to authenticated users (anon
--     PATCH returned no rows). Exact live policy unknown; the correct
--     policy below limits writes to admins and order-item artists.
-- =====================================================================


-- ── enum (created via dashboard — safe no-op if already exists) ──────
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('admin', 'artist', 'customer');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ── helper functions (created via dashboard; needed before RLS policies) ──
-- is_admin() and is_artist() are used in USING clauses across all tables.
-- SECURITY DEFINER so callers cannot bypass the profiles lookup.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_artist()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('artist', 'admin')
  );
$$;


-- ── profiles ──────────────────────────────────────────────────────────
-- Created via Supabase dashboard; trigger + RLS handled in
-- 20260611120000_role_security.sql.
CREATE TABLE IF NOT EXISTS public.profiles (
  id         UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name  TEXT,
  username   TEXT,
  avatar_url TEXT,
  role       public.user_role NOT NULL DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- RLS for profiles is managed in 20260611120000_role_security.sql.


-- ── orders ────────────────────────────────────────────────────────────
-- Central order record; created via dashboard before migrations.
-- Columns were added incrementally (overdue_notified_at in
-- 20260609120000_add_overdue_notified_at.sql); all are included here
-- with IF NOT EXISTS to stay idempotent.
CREATE TABLE IF NOT EXISTS public.orders (
  id                       UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  UUID        NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  total_amount             INTEGER     NOT NULL,
  shipping_address         JSONB,
  destination_state        TEXT,
  status                   TEXT        NOT NULL DEFAULT 'pending',
  stripe_payment_intent_id TEXT        UNIQUE,
  notes                    TEXT,
  payout_status            TEXT        NOT NULL DEFAULT 'holding',
  payout_eligible_at       TIMESTAMPTZ,
  tracking_number          TEXT,
  label_url                TEXT,
  label_cost_cents         INTEGER,
  carrier                  TEXT,
  shipped_at               TIMESTAMPTZ,
  delivered_at             TIMESTAMPTZ,
  overdue_notified_at      TIMESTAMPTZ,
  insurance_id             TEXT,
  insurance_amount_cents   INTEGER,
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes used by edge functions
CREATE INDEX IF NOT EXISTS orders_user_id_idx                ON public.orders (user_id);
CREATE INDEX IF NOT EXISTS orders_stripe_intent_idx          ON public.orders (stripe_payment_intent_id);
CREATE INDEX IF NOT EXISTS orders_tracking_number_idx        ON public.orders (tracking_number);
CREATE INDEX IF NOT EXISTS orders_payout_eligible_idx        ON public.orders (payout_eligible_at)
  WHERE payout_status = 'holding';

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Drop any existing orders policies before recreating so this file is
-- re-runnable without "already exists" errors.
DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.orders', pol);
  END LOOP;
END $$;

-- SELECT: owner (customer), artist on the order, or admin.
-- SECURITY FIX: live DB had an open SELECT that exposed all orders
-- (including shipping_address and total_amount) to unauthenticated callers.
CREATE POLICY "orders are visible to owner, artist, and admin"
  ON public.orders FOR SELECT
  USING (
    auth.uid() = user_id
    OR public.is_admin()
    OR id IN (
      SELECT oi.order_id
      FROM public.order_items oi
      JOIN public.artist_accounts aa ON aa.id = oi.artist_id
      WHERE aa.user_id = auth.uid()
    )
  );

-- UPDATE: admins and artists who have items in the order.
-- Artists need UPDATE to mark orders completed (useArtistOrders.ts).
-- Admins need UPDATE to change status from the dashboard.
-- Customers must NOT be able to change their own order status directly.
CREATE POLICY "orders can be updated by artist or admin"
  ON public.orders FOR UPDATE
  USING (
    public.is_admin()
    OR id IN (
      SELECT oi.order_id
      FROM public.order_items oi
      JOIN public.artist_accounts aa ON aa.id = oi.artist_id
      WHERE aa.user_id = auth.uid()
    )
  );

-- INSERT: edge functions use the service role (bypasses RLS).
-- No INSERT policy is intentional — orders are only created server-side.

-- DELETE: admins only (rare; avoid accidental deletions).
CREATE POLICY "orders can be deleted by admin"
  ON public.orders FOR DELETE
  USING (public.is_admin());


-- ── cart_reservations ─────────────────────────────────────────────────
-- Holds short-lived stock locks created by reserve_cart_items and
-- cleared by process-payment once checkout succeeds. TTL is 15 minutes.
CREATE TABLE IF NOT EXISTS public.cart_reservations (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id    UUID        NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  quantity   INTEGER     NOT NULL CHECK (quantity > 0),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '15 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_id)
);

CREATE INDEX IF NOT EXISTS cart_reservations_user_id_idx   ON public.cart_reservations (user_id);
CREATE INDEX IF NOT EXISTS cart_reservations_expires_at_idx ON public.cart_reservations (expires_at);

ALTER TABLE public.cart_reservations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users manage own cart reservations" ON public.cart_reservations;
CREATE POLICY "users manage own cart reservations"
  ON public.cart_reservations
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);


-- ── feedback_submissions ──────────────────────────────────────────────
-- Bug reports submitted by artists via ArtistFeedbackPage. Feature
-- requests are stored as forum_posts (see 20260616120000_forum.sql).
CREATE TABLE IF NOT EXISTS public.feedback_submissions (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  submitter_name TEXT,
  title          TEXT        NOT NULL,
  description    TEXT,
  status         TEXT        NOT NULL DEFAULT 'open',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feedback_submissions_user_id_idx ON public.feedback_submissions (user_id);
CREATE INDEX IF NOT EXISTS feedback_submissions_status_idx  ON public.feedback_submissions (status);

ALTER TABLE public.feedback_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated users can submit feedback" ON public.feedback_submissions;
DROP POLICY IF EXISTS "admins can view and update all feedback" ON public.feedback_submissions;

-- Any authenticated user can insert (artists submit bugs).
CREATE POLICY "authenticated users can submit feedback"
  ON public.feedback_submissions FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Users can see their own submissions.
CREATE POLICY "users can view own feedback"
  ON public.feedback_submissions FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- Admins can update status (mark open → in_review → resolved).
CREATE POLICY "admins can update feedback status"
  ON public.feedback_submissions FOR UPDATE
  USING (public.is_admin());


-- ── return_requests ───────────────────────────────────────────────────
-- Created by create-return-label edge function. claimed_refund_amount_cents
-- was added in 20260616150000_return_claimed_amount.sql — included here
-- with IF NOT EXISTS for completeness.
CREATE TABLE IF NOT EXISTS public.return_requests (
  id                          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id                    UUID        NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  user_id                     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reason                      TEXT        NOT NULL,
  status                      TEXT        NOT NULL DEFAULT 'label_issued',
  is_full_refund              BOOLEAN     NOT NULL DEFAULT false,
  carrier_claim_needed        BOOLEAN     NOT NULL DEFAULT false,
  dispute_flagged             BOOLEAN     NOT NULL DEFAULT false,
  customer_photo_url          TEXT,
  artist_condition            TEXT,
  artist_condition_photo_url  TEXT,
  return_label_url            TEXT,
  return_tracking_number      TEXT,
  label_cost_cents            INTEGER,
  refund_amount_cents         INTEGER,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- claimed_refund_amount_cents added later; use ADD COLUMN IF NOT EXISTS
-- so the 20260616150000 migration remains the canonical add-location.
ALTER TABLE public.return_requests
  ADD COLUMN IF NOT EXISTS claimed_refund_amount_cents INTEGER;

CREATE INDEX IF NOT EXISTS return_requests_order_id_idx ON public.return_requests (order_id);
CREATE INDEX IF NOT EXISTS return_requests_user_id_idx  ON public.return_requests (user_id);

ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users can view own return requests"   ON public.return_requests;
DROP POLICY IF EXISTS "admins can view all return requests"  ON public.return_requests;
DROP POLICY IF EXISTS "admins can update return requests"    ON public.return_requests;

-- Customers see their own; artists see returns for their orders; admins see all.
CREATE POLICY "return requests are visible to parties"
  ON public.return_requests FOR SELECT
  USING (
    auth.uid() = user_id
    OR public.is_admin()
    OR order_id IN (
      SELECT oi.order_id
      FROM public.order_items oi
      JOIN public.artist_accounts aa ON aa.id = oi.artist_id
      WHERE aa.user_id = auth.uid()
    )
  );

-- Only admins can update return records (approve/deny damage claims, etc.).
CREATE POLICY "admins can update return requests"
  ON public.return_requests FOR UPDATE
  USING (public.is_admin());


-- ── rate_limit_events (backing table for check_rate_limit) ─────────────
-- Each call to check_rate_limit inserts one row; old rows are pruned
-- by the function itself to keep the table small.
CREATE TABLE IF NOT EXISTS public.rate_limit_events (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier TEXT        NOT NULL,
  endpoint   TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limit_events_lookup_idx
  ON public.rate_limit_events (identifier, endpoint, created_at);

-- Service role only — never exposed via PostgREST to user-facing clients.
ALTER TABLE public.rate_limit_events ENABLE ROW LEVEL SECURITY;
-- (no SELECT/INSERT policies: only service_role calls this via SECURITY DEFINER function)


-- ── Function: check_rate_limit ────────────────────────────────────────
-- Sliding-window rate limiter. Called by edge functions via supabaseAdmin
-- (service role). Returns true if the request is allowed, false if over limit.
-- SECURITY DEFINER so user-role callers cannot bypass RLS on rate_limit_events.
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_identifier    TEXT,
  p_endpoint      TEXT,
  p_max_requests  INTEGER,
  p_window_seconds INTEGER
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  window_start TIMESTAMPTZ;
  request_count INTEGER;
BEGIN
  window_start := now() - (p_window_seconds * INTERVAL '1 second');

  -- Count requests inside the sliding window
  SELECT COUNT(*)
  INTO request_count
  FROM public.rate_limit_events
  WHERE identifier = p_identifier
    AND endpoint   = p_endpoint
    AND created_at > window_start;

  IF request_count >= p_max_requests THEN
    RETURN false;
  END IF;

  -- Record this request
  INSERT INTO public.rate_limit_events (identifier, endpoint)
  VALUES (p_identifier, p_endpoint);

  -- Prune events outside the window to keep the table small
  DELETE FROM public.rate_limit_events
  WHERE identifier = p_identifier
    AND endpoint   = p_endpoint
    AND created_at <= window_start;

  RETURN true;
END;
$$;


-- ── Function: reserve_cart_items ──────────────────────────────────────
-- Atomically locks stock for all items in a customer's cart for 15
-- minutes. Called from CheckoutPage.tsx before the payment intent is
-- created. Returns { success, errors, expires_at } as JSONB.
--
-- On success:  upserts cart_reservations rows, returns success=true
-- On failure:  returns success=false with per-item error details
--              (title of the item, available quantity)
CREATE OR REPLACE FUNCTION public.reserve_cart_items(
  p_user_id UUID,
  p_items   JSONB       -- [{item_id: uuid, quantity: int}, ...]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item         JSONB;
  item_id      UUID;
  qty          INTEGER;
  available    INTEGER;
  item_title   TEXT;
  errors       JSONB  := '[]'::JSONB;
  expires_at   TIMESTAMPTZ := now() + INTERVAL '15 minutes';
BEGIN
  -- Validate each requested item
  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    item_id := (item->>'item_id')::UUID;
    qty     := (item->>'quantity')::INTEGER;

    SELECT i.quantity, i.title
    INTO available, item_title
    FROM public.items i
    WHERE i.id = item_id
      AND i.status IN ('active', 'sold_out')  -- include sold_out; stock check is below
    FOR UPDATE;                                -- lock row to prevent concurrent races

    IF NOT FOUND OR available < qty THEN
      errors := errors || jsonb_build_object(
        'item_id',   item_id,
        'title',     COALESCE(item_title, 'Unknown item'),
        'available', COALESCE(available, 0)
      );
    END IF;
  END LOOP;

  IF jsonb_array_length(errors) > 0 THEN
    RETURN jsonb_build_object('success', false, 'errors', errors, 'expires_at', NULL);
  END IF;

  -- All items are available — upsert reservations
  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    item_id := (item->>'item_id')::UUID;
    qty     := (item->>'quantity')::INTEGER;

    INSERT INTO public.cart_reservations (user_id, item_id, quantity, expires_at)
    VALUES (p_user_id, item_id, qty, expires_at)
    ON CONFLICT (user_id, item_id)
    DO UPDATE SET quantity = EXCLUDED.quantity, expires_at = EXCLUDED.expires_at;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'errors', '[]'::JSONB, 'expires_at', expires_at);
END;
$$;
