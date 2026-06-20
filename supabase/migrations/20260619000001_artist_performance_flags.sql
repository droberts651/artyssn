-- Artist performance monitoring — implements the three thresholds promised in
-- ArtistAgreementPage.tsx: ≥ 3.5 star rating, ≤ 72-hour response time,
-- < 5% dispute rate over 90 days. Falling below any threshold creates an open
-- flag for admin review; the agreement explicitly states this triggers a review,
-- not automatic suspension.

-- ─────────────────────────────────────────────────────────────────────────────
-- TABLE: artist_performance_flags
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE public.artist_performance_flags (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  flag_type       TEXT NOT NULL CHECK (flag_type IN ('low_rating', 'slow_response', 'high_dispute_rate')),
  metric_value    NUMERIC NOT NULL,   -- current computed value (e.g. 3.2 stars)
  threshold_value NUMERIC NOT NULL,   -- threshold that was breached (e.g. 3.5)
  status          TEXT NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at     TIMESTAMPTZ,
  reviewed_by     UUID REFERENCES auth.users(id),
  admin_notes     TEXT,
  -- One open flag per metric type per artist; a second run refreshes metric_value
  -- on the existing row rather than creating a duplicate.
  -- Once an admin marks a flag 'reviewed' or 'dismissed', a new open flag can be
  -- created by the next evaluation run if the artist is still below threshold.
  UNIQUE (artist_id, flag_type, status)
);

ALTER TABLE public.artist_performance_flags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins have full access to performance flags"
  ON public.artist_performance_flags
  FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- Indexes for the admin dashboard query and daily evaluation
CREATE INDEX artist_performance_flags_open_idx
  ON public.artist_performance_flags (artist_id)
  WHERE status = 'open';

CREATE INDEX artist_performance_flags_created_idx
  ON public.artist_performance_flags (created_at DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- FUNCTION: evaluate_artist_performance_metrics
--
-- Returns one row per artist with all three metrics computed over the trailing
-- window (default 90 days). Called by the evaluate-artist-performance edge
-- function once per day.
--
-- Design decisions documented here:
--
-- RATING: uses product_reviews joined to items, averaged over the window.
--   NULL when the artist has no reviews in the window (not flagged).
--
-- RESPONSE TIME: measured per individual customer message, not per conversation.
--   For each customer message, we find the artist's earliest reply in the same
--   conversation that arrived after it, and compute the gap in hours. We then
--   average those gaps across all customer messages in the window where the
--   artist did reply.
--
--   Rationale for per-message rather than per-conversation: a customer who
--   sends five messages and receives five slow replies gets five slow data points.
--   Per-conversation would hide this by counting only the first exchange.
--
--   Unanswered messages (no subsequent artist reply) are EXCLUDED from the
--   average. They are a "no response" signal, not a "slow response" signal.
--   An artist who ignores 90% of messages would show a deceptively good average
--   if those ignored messages were counted as 0-delay. Tracking no-response
--   rate separately is a future enhancement (see FUTURE WORK below).
--
--   NULL when the artist has no replied-to customer messages in the window.
--
-- DISPUTE RATE: disputed return_requests / total non-cancelled orders for this
--   artist in the window. Both counts use the order's created_at, not the
--   return request's, so the window consistently measures "orders placed in the
--   last 90 days."
--
--   NULL when the artist has 0 orders in the window (no denominator; not flagged).
--
-- FUTURE WORK: track "no response" rate separately — artists who never reply
--   at all won't appear slow in response_time (their messages are excluded), but
--   they ARE violating the 72-hour policy. A future flag type 'no_response' could
--   count customer messages with no artist reply in > 72 hours as its own metric.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.evaluate_artist_performance_metrics(
  p_since TIMESTAMPTZ DEFAULT now() - INTERVAL '90 days'
)
RETURNS TABLE (
  artist_id         UUID,
  avg_rating        NUMERIC,
  avg_response_hours NUMERIC,
  dispute_rate      NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH

  -- Average rating per artist over the window (NULL if no reviews)
  ratings AS (
    SELECT i.artist_id, AVG(pr.rating::NUMERIC) AS avg_rating
    FROM product_reviews pr
    JOIN items i ON i.id = pr.item_id
    WHERE pr.created_at >= p_since
    GROUP BY i.artist_id
  ),

  -- Response time: for each customer message where the artist replied,
  -- compute the gap to the artist's first reply after that message.
  response_pairs AS (
    SELECT
      c.artist_id,
      EXTRACT(EPOCH FROM (reply.created_at - cm.created_at)) / 3600.0 AS gap_hours
    FROM messages cm
    JOIN conversations c ON c.id = cm.conversation_id
    JOIN LATERAL (
      -- First artist message in this conversation that came after the customer message
      SELECT m.created_at
      FROM messages m
      WHERE m.conversation_id = cm.conversation_id
        AND m.sender_id       = c.artist_id          -- artist's reply
        AND m.created_at      > cm.created_at         -- strictly after customer msg
      ORDER BY m.created_at ASC
      LIMIT 1
    ) reply ON true  -- INNER: rows with no artist reply are dropped here
    WHERE cm.sender_id  = c.customer_id  -- only customer-initiated messages
      AND cm.created_at >= p_since
  ),
  responses AS (
    SELECT artist_id, AVG(gap_hours) AS avg_response_hours
    FROM response_pairs
    GROUP BY artist_id
  ),

  -- Dispute rate: disputed_orders / total_orders for this artist in the window
  artist_order_counts AS (
    SELECT oi.artist_id, COUNT(DISTINCT oi.order_id) AS total_orders
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.created_at >= p_since
      AND o.status     <> 'cancelled'
    GROUP BY oi.artist_id
  ),
  artist_dispute_counts AS (
    SELECT oi.artist_id, COUNT(DISTINCT rr.order_id) AS dispute_orders
    FROM return_requests rr
    JOIN order_items oi ON oi.order_id = rr.order_id
    JOIN orders o       ON o.id        = rr.order_id
    WHERE rr.dispute_flagged = true
      AND o.created_at      >= p_since
      AND o.status          <> 'cancelled'
    GROUP BY oi.artist_id
  )

  SELECT
    p.id                                                         AS artist_id,
    r.avg_rating,
    resp.avg_response_hours,
    CASE
      WHEN aoc.total_orders IS NULL OR aoc.total_orders = 0 THEN NULL
      ELSE COALESCE(adc.dispute_orders, 0)::NUMERIC
           / aoc.total_orders::NUMERIC
    END                                                          AS dispute_rate
  FROM profiles p
  LEFT JOIN ratings              r    ON r.artist_id    = p.id
  LEFT JOIN responses            resp ON resp.artist_id  = p.id
  LEFT JOIN artist_order_counts  aoc  ON aoc.artist_id   = p.id
  LEFT JOIN artist_dispute_counts adc ON adc.artist_id   = p.id
  WHERE p.role = 'artist';
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- INDEXES to speed up the metrics query
-- ─────────────────────────────────────────────────────────────────────────────

-- Response-time LATERAL: "messages in conversation X sent by artist, after time T"
CREATE INDEX IF NOT EXISTS messages_convo_sender_time_idx
  ON public.messages (conversation_id, sender_id, created_at);

-- Customer messages in a conversation in the window
CREATE INDEX IF NOT EXISTS messages_convo_created_idx
  ON public.messages (conversation_id, created_at);

-- Dispute rate: order items by artist in orders joined on order_id
CREATE INDEX IF NOT EXISTS order_items_artist_id_idx
  ON public.order_items (artist_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- CRON JOB
-- Schedule evaluate-artist-performance to run daily at 10:30 UTC (after the
-- flag-overdue-shipments job at 09:00).
--
-- This DO block extracts the CRON_SECRET from the existing release-payouts-daily
-- job (where it is already stored) rather than requiring you to hardcode it again.
-- If that job doesn't exist in this environment, the block raises a NOTICE and
-- skips scheduling — add the job manually via the Supabase dashboard in that case.
-- ─────────────────────────────────────────────────────────────────────────────

DO $$
DECLARE
  v_secret     TEXT;
  v_raw_cmd    TEXT;
BEGIN
  -- Pull CRON_SECRET from the existing payout job's stored command
  SELECT command INTO v_raw_cmd
  FROM   cron.job
  WHERE  jobname = 'release-payouts-daily'
  LIMIT  1;

  IF v_raw_cmd IS NULL THEN
    RAISE NOTICE 'evaluate-artist-performance cron job NOT scheduled — '
                 'release-payouts-daily job not found. '
                 'Add manually: SELECT cron.schedule(''evaluate-artist-performance-daily'', ''30 10 * * *'', $cmd$SELECT net.http_post(url:=''https://xxlqgljqtwmygexgwmny.supabase.co/functions/v1/evaluate-artist-performance'', headers:=jsonb_build_object(''Content-Type'',''application/json'',''x-cron-secret'',''<CRON_SECRET>''), body:=''{}'');$cmd$);';
    RETURN;
  END IF;

  -- Extract the secret value: it appears as  'x-cron-secret', '<SECRET>'  in the SQL string
  v_secret := split_part(
    split_part(v_raw_cmd, $$'x-cron-secret', '$$, 2),
    $$'$$,
    1
  );

  IF v_secret IS NULL OR v_secret = '' THEN
    RAISE NOTICE 'Could not extract CRON_SECRET from release-payouts-daily — schedule manually.';
    RETURN;
  END IF;

  PERFORM cron.schedule(
    'evaluate-artist-performance-daily',
    '30 10 * * *',
    format(
      $$
      SELECT net.http_post(
        url     := 'https://xxlqgljqtwmygexgwmny.supabase.co/functions/v1/evaluate-artist-performance',
        headers := jsonb_build_object(
          'Content-Type',  'application/json',
          'x-cron-secret', %L
        ),
        body    := '{}'::jsonb
      );
      $$,
      v_secret
    )
  );

  RAISE NOTICE 'Scheduled evaluate-artist-performance-daily at 10:30 UTC';
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Could not schedule cron job (%%): %%', SQLSTATE, SQLERRM;
END;
$$;
