-- Admin-only diagnostic views. These join with auth.users, which is not
-- accessible to the anon or authenticated roles, so they are naturally
-- service-role / SQL-editor only. Do NOT grant SELECT on these to anon
-- or authenticated.

-- ── v_artists ─────────────────────────────────────────────────────────────
-- One row per artist account. Quick lookup by name, email, or store name.

CREATE OR REPLACE VIEW public.v_artists AS
SELECT
  aa.user_id,
  p.full_name,
  u.email,
  aa.store_name,
  aa.is_shop_published                          AS shop_published,
  aa.on_break,
  aa.payout_enabled,
  aa.stripe_connect_id IS NOT NULL              AS stripe_connected,
  aa.stripe_connect_id,
  aa.admin_suspended,
  aa.admin_suspended_reason,
  aa.account_deactivated_at IS NOT NULL         AS deactivated,
  aa.custom_fee_percent,
  aa.ship_from_address IS NOT NULL              AS has_ship_from,
  u.created_at                                  AS joined_at
FROM  public.artist_accounts aa
JOIN  auth.users   u  ON u.id  = aa.user_id
LEFT JOIN public.profiles p ON p.id = aa.user_id
ORDER BY u.created_at DESC;


-- ── v_orders ──────────────────────────────────────────────────────────────
-- One row per order. Shows customer, stores involved, item titles, and
-- key financials — all without touching UUIDs.

CREATE OR REPLACE VIEW public.v_orders AS
SELECT
  o.id,
  LEFT(o.id::text, 8)                                       AS order_ref,
  o.status,
  o.created_at                                              AS order_date,

  -- Customer
  cp.full_name                                              AS customer_name,
  cu.email                                                  AS customer_email,

  -- What was ordered
  COUNT(oi.id)                                              AS line_items,
  string_agg(DISTINCT COALESCE(oi.item_title, '—'), ', ')  AS items,
  string_agg(DISTINCT COALESCE(aa.store_name, '—'), ', ')  AS stores,

  -- Money (dollars)
  ROUND(o.total_amount::numeric / 100, 2)                  AS total_dollars,

  -- Shipping
  o.tracking_number,
  o.carrier,
  o.shipped_at,
  o.delivered_at,

  -- Payout
  o.payout_status,
  o.payout_eligible_at,

  -- Stripe
  o.stripe_payment_intent_id

FROM  public.orders o
JOIN  auth.users         cu ON cu.id       = o.user_id
LEFT JOIN public.profiles      cp ON cp.id = o.user_id
LEFT JOIN public.order_items   oi ON oi.order_id  = o.id
LEFT JOIN public.artist_accounts aa ON aa.user_id = oi.artist_id
GROUP BY o.id, cp.full_name, cu.email
ORDER BY o.created_at DESC;


-- ── v_order_fulfillments ──────────────────────────────────────────────────
-- One row per (order, artist). Shows per-artist shipping and payout state
-- with human-readable names so you don't need to look up UUIDs separately.

CREATE OR REPLACE VIEW public.v_order_fulfillments AS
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
  f.self_attested_at,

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
