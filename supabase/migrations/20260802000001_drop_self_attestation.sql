-- Self-attested delivery confirmation is permanently discontinued (policy
-- change: all shipping must go through Artyssn's EasyPost integration —
-- see self-attest-delivery/index.ts, now a 410 Gone stub). This is still a
-- pre-launch project with zero real sales, and a direct query confirmed
-- self_attested_at/self_attested_tracking are NULL on every existing row in
-- both orders and order_fulfillments — so there's no history to preserve,
-- and these columns can be dropped outright rather than just left unused.

-- v_order_fulfillments selects order_fulfillments.self_attested_at, so the
-- view has to be dropped and recreated without it before that column can be
-- dropped. Recreating resets the view's privileges to default, so the
-- anon/authenticated REVOKE + service_role GRANT from
-- 20260802000000_restrict_fulfillments_view.sql has to be reapplied here too.
DROP VIEW public.v_order_fulfillments;

CREATE VIEW public.v_order_fulfillments AS
SELECT
  LEFT(f.order_id::text, 8)                             AS order_ref,
  f.order_id,
  f.id                                                  AS fulfillment_id,

  -- Customer
  cp.full_name                                          AS customer_name,
  cu.email                                              AS customer_email,

  -- Artist
  ap.full_name                                          AS artist_name,
  aa.store_name,

  -- Fulfillment state
  f.status,
  f.tracking_number,
  f.carrier,
  f.shipped_at,
  f.delivered_at,

  -- Label cost (dollars)
  ROUND(f.label_cost_cents::numeric / 100, 2)           AS label_cost_dollars,

  -- Insurance
  ROUND(f.insurance_amount_cents::numeric / 100, 2)     AS insured_dollars,

  -- Payout
  f.payout_status,
  f.payout_eligible_at,

  -- Order context
  o.created_at                                          AS order_date,
  ROUND(o.total_amount::numeric / 100, 2)               AS order_total_dollars,
  o.status                                              AS order_status

FROM  public.order_fulfillments f
JOIN  public.orders          o  ON o.id         = f.order_id
JOIN  auth.users             cu ON cu.id        = o.user_id
LEFT JOIN public.profiles    cp ON cp.id        = o.user_id
LEFT JOIN public.profiles    ap ON ap.id        = f.artist_id
LEFT JOIN public.artist_accounts aa ON aa.user_id = f.artist_id
ORDER BY o.created_at DESC;

REVOKE SELECT ON public.v_order_fulfillments FROM anon, authenticated;
GRANT SELECT ON public.v_order_fulfillments TO service_role;

ALTER TABLE public.order_fulfillments
  DROP COLUMN IF EXISTS self_attested_at,
  DROP COLUMN IF EXISTS self_attested_tracking;

ALTER TABLE public.orders
  DROP COLUMN IF EXISTS self_attested_at,
  DROP COLUMN IF EXISTS self_attested_tracking;
