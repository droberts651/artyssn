-- =====================================================================
-- DOCUMENT content tables: ai_usage, artist_stories, item_images,
-- item_stories, carts
--
-- All five tables were created and have all policies exclusively via
-- the Supabase dashboard. Captured here verbatim.
-- =====================================================================


-- ── ai_usage ─────────────────────────────────────────────────────────
-- Tracks AI story-generation calls per artist for usage/billing. Only
-- artists and admins ever need to read or write this table.
CREATE TABLE IF NOT EXISTS public.ai_usage (
  id                   UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id            UUID    REFERENCES public.profiles(id) ON DELETE NO ACTION,
  used_at              TIMESTAMPTZ DEFAULT now(),
  estimated_grams_co2  NUMERIC DEFAULT 1.0
);

CREATE INDEX IF NOT EXISTS ai_usage_artist_id_idx ON public.ai_usage (artist_id);

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ai_usage'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.ai_usage', pol);
  END LOOP;
END $$;

CREATE POLICY "artists can log own ai usage"
  ON public.ai_usage FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = artist_id);

CREATE POLICY "artists can view own ai usage"
  ON public.ai_usage FOR SELECT TO authenticated
  USING (auth.uid() = artist_id);

CREATE POLICY "admins can view all ai usage"
  ON public.ai_usage FOR SELECT TO authenticated
  USING (public.is_admin());


-- ── artist_stories ────────────────────────────────────────────────────
-- Rich editorial content (blog-style) authored by artists. Published
-- stories are publicly readable via /stories/:slug.
CREATE TABLE IF NOT EXISTS public.artist_stories (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id      UUID        REFERENCES public.profiles(id) ON DELETE CASCADE,
  title          TEXT        NOT NULL,
  content        TEXT        NOT NULL,
  summary        TEXT,
  cover_image_url TEXT,
  story_type     TEXT        DEFAULT 'other',
  slug           TEXT,
  blocks         JSONB       DEFAULT '[]'::jsonb,
  is_published   BOOLEAN     DEFAULT false,
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS artist_stories_artist_id_idx   ON public.artist_stories (artist_id);
CREATE INDEX IF NOT EXISTS artist_stories_slug_idx        ON public.artist_stories (slug);
CREATE INDEX IF NOT EXISTS artist_stories_published_idx   ON public.artist_stories (is_published) WHERE is_published = true;

ALTER TABLE public.artist_stories ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'artist_stories'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.artist_stories', pol);
  END LOOP;
END $$;

-- Stories are displayed publicly on artist profile pages and /stories/:slug.
CREATE POLICY "stories are publicly viewable"
  ON public.artist_stories FOR SELECT
  USING (true);

CREATE POLICY "artists can insert own stories"
  ON public.artist_stories FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = artist_id);

CREATE POLICY "artists can update own stories"
  ON public.artist_stories FOR UPDATE TO authenticated
  USING (auth.uid() = artist_id);

CREATE POLICY "artists can delete own stories"
  ON public.artist_stories FOR DELETE TO authenticated
  USING (auth.uid() = artist_id);


-- ── item_images ───────────────────────────────────────────────────────
-- Additional gallery images for a listing beyond the primary image_url
-- stored on the items row itself.
CREATE TABLE IF NOT EXISTS public.item_images (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id       UUID        NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  url           TEXT        NOT NULL,
  display_order INTEGER     DEFAULT 0,
  is_cover      BOOLEAN     DEFAULT false,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS item_images_item_id_idx ON public.item_images (item_id);

ALTER TABLE public.item_images ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'item_images'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.item_images', pol);
  END LOOP;
END $$;

-- Product images are public (displayed on listing/detail pages).
CREATE POLICY "item images are publicly viewable"
  ON public.item_images FOR SELECT
  USING (true);

-- Write access gated on owning the parent item (checked via items join).
CREATE POLICY "artists can insert images for own items"
  ON public.item_images FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_images.item_id
        AND items.artist_id = auth.uid()
    )
  );

CREATE POLICY "artists can delete images for own items"
  ON public.item_images FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_images.item_id
        AND items.artist_id = auth.uid()
    )
  );


-- ── item_stories ──────────────────────────────────────────────────────
-- Junction table linking items to artist_stories (many-to-many).
-- No PK column — composite PK on (item_id, story_id).
CREATE TABLE IF NOT EXISTS public.item_stories (
  item_id       UUID    NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  story_id      UUID    NOT NULL REFERENCES public.artist_stories(id) ON DELETE CASCADE,
  display_order INTEGER DEFAULT 0,
  PRIMARY KEY (item_id, story_id)
);

CREATE INDEX IF NOT EXISTS item_stories_item_id_idx ON public.item_stories (item_id);

ALTER TABLE public.item_stories ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'item_stories'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.item_stories', pol);
  END LOOP;
END $$;

-- Story-item associations are public (shown on product pages).
CREATE POLICY "item stories are publicly viewable"
  ON public.item_stories FOR SELECT
  USING (true);

-- Only the artist who owns the item can attach/remove stories from it.
CREATE POLICY "artists can attach stories to own items"
  ON public.item_stories FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_stories.item_id
        AND items.artist_id = auth.uid()
    )
  );

CREATE POLICY "artists can remove stories from own items"
  ON public.item_stories FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_stories.item_id
        AND items.artist_id = auth.uid()
    )
  );


-- ── carts ─────────────────────────────────────────────────────────────
-- Server-side cart persistence. item_id is TEXT (not UUID FK) because
-- the dashboard created it before items was properly typed. The Zustand
-- cartStore in the frontend is the primary cart, with this table used
-- for cross-device persistence.
CREATE TABLE IF NOT EXISTS public.carts (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id    TEXT        NOT NULL,
  name       TEXT        NOT NULL,
  price      NUMERIC     NOT NULL,
  quantity   INTEGER     NOT NULL DEFAULT 1,
  image      TEXT        DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS carts_user_id_idx ON public.carts (user_id);

ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'carts'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.carts', pol);
  END LOOP;
END $$;

-- Users have full control of their own cart rows only.
CREATE POLICY "users manage own cart"
  ON public.carts FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
