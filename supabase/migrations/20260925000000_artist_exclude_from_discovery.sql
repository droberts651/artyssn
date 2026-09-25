-- Decouples "directly reachable by URL" from "surfaced in public discovery".
-- is_shop_published already gates direct navigation (ArtistShopPage,
-- ArtistBioPage) and is required to be true for the Playwright suite's QA
-- Test Shop (tests/helpers/testAccounts.ts) since those tests hit
-- /artists/:id/shop directly with no owner session. But "published" is also
-- the exact predicate every discovery surface uses (home page New Arrivals,
-- /new-arrivals, /browse, Featured Artists, /artists directory, sitemap) —
-- so the QA account's real test listings leak into all of them alongside
-- genuine artists. This column lets a shop stay directly viewable while
-- being excluded from anything a customer would browse/search/discover.
--
-- Deliberately NOT added to the anon/authenticated UPDATE column grant in
-- 20260917000002_artist_slug_grant_hardening_fix.sql — only service_role
-- (migrations, admin tooling run server-side) can set this, same
-- protection model as admin_suspended gets from its trigger, achieved here
-- for free since the column was never made writable by clients to begin with.
ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS exclude_from_discovery BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.artist_accounts.exclude_from_discovery IS
  'Hides this shop and its items from all public discovery surfaces (New
   Arrivals, Browse, Featured Artists, /artists directory, sitemap) while
   leaving is_shop_published-gated direct URLs (shop page, product pages)
   unaffected. For known test/QA accounts, not artist- or admin-UI-editable —
   set directly via SQL.';

-- The Playwright QA Test Shop (tests/helpers/testAccounts.ts) is a real,
-- published account on production so its shop page and checkout flow are
-- directly reachable by URL — exclude it from discovery so its listings
-- don't show up to real customers.
UPDATE public.artist_accounts
SET exclude_from_discovery = true
WHERE user_id = '43b2c985-31a1-48a4-8d23-86c79d3289a2';
