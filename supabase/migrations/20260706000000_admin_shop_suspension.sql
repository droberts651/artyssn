-- 1. artist_accounts had NO admin UPDATE policy at all — only artists could update
--    their own row. The custom-fee-rate admin editor (AdminArtistsTab.tsx) has been
--    silently failing RLS since it was added. Fix that, and give admin the access
--    needed for the new shop-suspension feature below.
CREATE POLICY "admin manages artist accounts" ON public.artist_accounts
  FOR ALL TO authenticated
  USING (is_admin());

-- 2. Admin-driven shop suspension — independent of the artist's own is_shop_published
--    toggle and of on_break. When admin_suspended is true, is_shop_published is also
--    forced false, and the artist cannot toggle it back on themselves (see policy below)
--    until an admin lifts the suspension. Existing visibility gates across the app
--    already check is_shop_published, so nothing else needs to change to hide the shop.
ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS admin_suspended        BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admin_suspended_reason  TEXT,
  ADD COLUMN IF NOT EXISTS admin_suspended_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_suspended_by      UUID REFERENCES auth.users(id);

COMMENT ON COLUMN public.artist_accounts.admin_suspended IS
  'Admin-forced shop suspension, independent of the artist''s own is_shop_published
   toggle and on_break. Blocks the artist from setting is_shop_published back to true
   (enforced by the "Artists can update their own accounts" policy WITH CHECK clause
   and the protect_admin_suspension_fields trigger) until an admin lifts it.';

-- 3. Replace the artist self-update policy so it can't be used to re-publish a
--    suspended shop.
DROP POLICY IF EXISTS "Artists can update their own accounts" ON public.artist_accounts;
CREATE POLICY "Artists can update their own accounts" ON public.artist_accounts
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND (admin_suspended = false OR is_shop_published = false)
  );

-- 4. RLS's WITH CHECK above only blocks re-publishing — it doesn't stop an artist from
--    directly clearing admin_suspended itself via a raw API call (RLS is row-level, not
--    column-level). This trigger closes that gap: only an admin session can change any
--    of the admin_suspended* columns.
CREATE OR REPLACE FUNCTION public.protect_admin_suspension_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() AND (
    NEW.admin_suspended IS DISTINCT FROM OLD.admin_suspended OR
    NEW.admin_suspended_reason IS DISTINCT FROM OLD.admin_suspended_reason OR
    NEW.admin_suspended_at IS DISTINCT FROM OLD.admin_suspended_at OR
    NEW.admin_suspended_by IS DISTINCT FROM OLD.admin_suspended_by
  ) THEN
    RAISE EXCEPTION 'Only admins can change shop suspension status';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_admin_suspension_fields_trigger ON public.artist_accounts;
CREATE TRIGGER protect_admin_suspension_fields_trigger
  BEFORE UPDATE ON public.artist_accounts
  FOR EACH ROW EXECUTE FUNCTION public.protect_admin_suspension_fields();

-- 5. Soft-delete sentinel for items — reuses the existing status column (already the
--    universal public-visibility gate via `.eq("status", "active")` everywhere), so no
--    other query in the app needs to change to hide a removed artist's listings.
COMMENT ON COLUMN public.items.status IS
  'active = publicly visible. Also used: sold, and removed_by_admin (set when an admin
   deactivates the artist''s account — hides the listing everywhere without deleting the
   row, so order history referencing it stays intact).';
