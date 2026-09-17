-- Corrects 20260917000001: a bare `REVOKE INSERT (slug), UPDATE (slug) ...`
-- only removes a column-level grant entry — it cannot undo the pre-existing
-- blanket table-level grant Supabase sets up by default (`GRANT ALL ON
-- ALL TABLES ... TO anon, authenticated`), under which a column stays
-- writable regardless of any column-specific REVOKE against it. Confirmed
-- live: after that migration, anon/authenticated still showed INSERT/UPDATE
-- on slug in information_schema.column_privileges.
--
-- The only correct way to carve one column out of a table-level grant is to
-- REVOKE the table-level grant, then GRANT back every other column
-- explicitly (same two-step pattern as 20260903000001_orders_update_admin_only.sql).
-- artist_accounts has many legitimate client write sites (ArtistProfilePage,
-- ArtistDashboard's break/publish toggles, useConnectStripe, ...) — rather
-- than re-auditing and column-scoping all of them right now (a separate,
-- larger hardening pass), this re-grants every column exactly as before
-- except slug, so no other write path's behavior changes.
REVOKE INSERT, UPDATE ON public.artist_accounts FROM anon, authenticated;

GRANT INSERT (
  id, user_id, stripe_connect_id, store_name, payout_enabled, created_at, updated_at,
  banner_image_url, ship_from_address, social_links, bio_banner_image_url,
  is_shop_published, on_break, break_started_at, break_returns_at, break_message,
  custom_fee_percent, custom_fee_expires_at, admin_suspended, admin_suspended_reason,
  admin_suspended_at, admin_suspended_by, account_deactivated_at, account_deactivated_by,
  hero_opt_out, shop_logo_url, default_tax_category
) ON public.artist_accounts TO anon, authenticated;

GRANT UPDATE (
  id, user_id, stripe_connect_id, store_name, payout_enabled, created_at, updated_at,
  banner_image_url, ship_from_address, social_links, bio_banner_image_url,
  is_shop_published, on_break, break_started_at, break_returns_at, break_message,
  custom_fee_percent, custom_fee_expires_at, admin_suspended, admin_suspended_reason,
  admin_suspended_at, admin_suspended_by, account_deactivated_at, account_deactivated_by,
  hero_opt_out, shop_logo_url, default_tax_category
) ON public.artist_accounts TO anon, authenticated;
