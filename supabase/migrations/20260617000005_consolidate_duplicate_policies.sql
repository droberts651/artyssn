-- =====================================================================
-- CONSOLIDATE DUPLICATE POLICIES
--
-- The pg_policies audit (2026-06-17) found 61 dashboard-created
-- policies alongside 31 migration-tracked ones. Many tables had
-- 2-3 policies doing the same thing under different names. This
-- migration drops all duplicates and establishes one canonical policy
-- per permission per table.
--
-- Behavioral changes (diffs vs. pre-consolidation state):
--
--   feedback_submissions INSERT
--     Before: auth.uid() IS NOT NULL  ← any authenticated user could
--             insert a row with any user_id value
--     After:  auth.uid() = user_id    ← enforces ownership at insert
--     Impact: TIGHTER. Closes a data-integrity gap where a user could
--             submit feedback attributed to another user's ID.
--
--   forum_posts SELECT
--     Before: TO authenticated USING (true)  ← auth'd users only
--             (dashboard "forum_select" additionally allowed anon)
--     After:  USING (true) for all roles     ← anon-readable
--     Impact: WIDER for anon. No practical change since "forum_select"
--             already allowed anon reads; this removes the inconsistency
--             and makes the migration the authoritative source.
--
--   forum_posts INSERT
--     Before: "forum_insert" (dashboard) allowed any authenticated user
--             to post. Route /artist/forum is gated to artist/admin by
--             ProtectedRoute, but the raw API was unguarded.
--     After:  artist/admin only (is_admin() OR is_artist())
--     Impact: TIGHTER. Restores the intended access control.
--
--   forum_posts UPDATE
--     Before: author only
--     After:  author OR is_admin()
--     Impact: WIDER for admins. Allows admins to edit any post (e.g.,
--             to remove policy-violating content). Previously covered
--             by a separate dashboard "Admins have full access" ALL
--             policy which is now removed.
--
--   product_reviews DELETE
--     Before: is_admin() only (migration policy)
--             auth.uid() = user_id (dashboard "Users can delete own review")
--     After:  is_admin() OR auth.uid() = user_id  ← both in one policy
--     Impact: No net change (both paths were already live via
--             PERMISSIVE OR). Consolidation only.
--
--   product_reviews UPDATE
--     Before: dashboard-only "Users can update own review"
--     After:  same logic, now migration-tracked
--     Impact: No behavior change; just gaining version-control coverage.
-- =====================================================================


-- ── cart_reservations ─────────────────────────────────────────────────
-- "Users manage own reservations" is an exact duplicate of the migration
-- policy "users manage own cart reservations". Drop the duplicate.
DROP POLICY IF EXISTS "Users manage own reservations" ON public.cart_reservations;


-- ── feedback_submissions ──────────────────────────────────────────────
-- Drop the loose migration INSERT and all dashboard duplicates; recreate
-- with the tighter ownership check.
DROP POLICY IF EXISTS "authenticated users can submit feedback" ON public.feedback_submissions;
DROP POLICY IF EXISTS "feedback_insert"        ON public.feedback_submissions;
DROP POLICY IF EXISTS "feedback_select_admin"  ON public.feedback_submissions;
DROP POLICY IF EXISTS "feedback_select_own"    ON public.feedback_submissions;
DROP POLICY IF EXISTS "feedback_update_admin"  ON public.feedback_submissions;

-- Recreate INSERT with the correct ownership constraint.
-- (SELECT and UPDATE migration policies are unchanged and kept as-is.)
CREATE POLICY "authenticated users can submit feedback"
  ON public.feedback_submissions FOR INSERT
  WITH CHECK (auth.uid() = user_id);


-- ── forum_posts ───────────────────────────────────────────────────────
-- 13 policies existed (4 migration + 9 dashboard). Drop all and
-- recreate the 4 canonical ones.
DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'forum_posts'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.forum_posts', pol);
  END LOOP;
END $$;

-- Anyone (including anon) can read posts — consistent with the live
-- state that dashboard policy "forum_select" already allowed anon.
CREATE POLICY "forum_posts_select"
  ON public.forum_posts FOR SELECT
  USING (true);

-- Only artists and admins can create top-level posts or replies.
-- /artist/forum route is also gated by ProtectedRoute on the frontend.
CREATE POLICY "forum_posts_insert"
  ON public.forum_posts FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND (public.is_admin() OR public.is_artist()));

-- Authors edit their own posts; admins can edit any post (moderation).
CREATE POLICY "forum_posts_update"
  ON public.forum_posts FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin())
  WITH CHECK (author_id = auth.uid() OR public.is_admin());

-- Authors delete their own posts; admins can delete any post.
CREATE POLICY "forum_posts_delete"
  ON public.forum_posts FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin());


-- ── forum_votes ───────────────────────────────────────────────────────
-- 6 policies existed (3 migration + 3 dashboard duplicates). Drop all,
-- recreate 3 canonical ones. SELECT extended to all roles so vote
-- counts are visible publicly (consistent with live "votes_select" state).
DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'forum_votes'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.forum_votes', pol);
  END LOOP;
END $$;

CREATE POLICY "forum_votes_select"
  ON public.forum_votes FOR SELECT
  USING (true);

CREATE POLICY "forum_votes_insert"
  ON public.forum_votes FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "forum_votes_delete"
  ON public.forum_votes FOR DELETE TO authenticated
  USING (user_id = auth.uid());


-- ── product_reviews ───────────────────────────────────────────────────
-- 9 policies existed (3 migration + 6 dashboard). Drop all, recreate
-- 4 canonical ones (SELECT, INSERT, UPDATE, DELETE).
DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'product_reviews'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.product_reviews', pol);
  END LOOP;
END $$;

-- Reviews are public (marketplace product pages).
CREATE POLICY "product_reviews_select"
  ON public.product_reviews FOR SELECT
  USING (true);

-- Authenticated users submit reviews for their own user_id.
CREATE POLICY "product_reviews_insert"
  ON public.product_reviews FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Users edit their own reviews.
CREATE POLICY "product_reviews_update"
  ON public.product_reviews FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

-- Users delete their own reviews; admins can remove any review.
CREATE POLICY "product_reviews_delete"
  ON public.product_reviews FOR DELETE
  USING (public.is_admin() OR auth.uid() = user_id);


-- ── profiles ─────────────────────────────────────────────────────────
-- Drop the dashboard duplicate UPDATE (no WITH CHECK) and add the
-- admin ALL policy that was dashboard-only.
DROP POLICY IF EXISTS "Users can update their own profile"  ON public.profiles;
DROP POLICY IF EXISTS "Admins have full access to profiles" ON public.profiles;

CREATE POLICY "admins have full access to profiles"
  ON public.profiles FOR ALL
  USING (public.is_admin());
-- (SELECT "profiles are publicly readable" and UPDATE "users can update
-- own profile" from 20260611120000_role_security.sql are kept as-is.)


-- ── artist_accounts ───────────────────────────────────────────────────
-- The baseline migration (20250413121200_artist_payments.sql) created
-- SELECT and UPDATE policies but omitted INSERT. The dashboard filled
-- the gap. Capture it here. Also capture columns added via dashboard.
DROP POLICY IF EXISTS "Artists can insert their own accounts" ON public.artist_accounts;

CREATE POLICY "Artists can insert their own accounts"
  ON public.artist_accounts FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Schema drift: these columns were added via the dashboard after the
-- original migration. Add IF NOT EXISTS so this is idempotent.
ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS banner_image_url TEXT,
  ADD COLUMN IF NOT EXISTS ship_from_address JSONB,
  ADD COLUMN IF NOT EXISTS social_links      JSONB DEFAULT '{}'::jsonb;


-- ── transactions ──────────────────────────────────────────────────────
-- Add the admin ALL policy that was dashboard-only. Also capture the
-- payout columns added via dashboard (already noted in baseline schema
-- comments; capturing here for completeness).
DROP POLICY IF EXISTS "Admins have full access to transactions" ON public.transactions;

CREATE POLICY "admins have full access to transactions"
  ON public.transactions FOR ALL
  USING (public.is_admin());

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS payout_eligible_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payout_status       TEXT DEFAULT 'holding';
