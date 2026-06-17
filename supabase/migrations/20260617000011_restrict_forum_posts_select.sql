-- Restrict forum_posts SELECT to artists and admins only.
--
-- The consolidation migration (20260617000005) widened SELECT to all
-- roles (USING true) to match the live dashboard state, but the
-- intended design is artist/admin-only visibility — same gate as INSERT.
--
-- is_artist() checks role IN ('artist', 'admin'), so a single
-- is_artist() call covers both; no explicit OR is_admin() needed.

DROP POLICY IF EXISTS "forum_posts_select" ON public.forum_posts;

CREATE POLICY "forum_posts_select"
  ON public.forum_posts FOR SELECT TO authenticated
  USING (public.is_artist());
