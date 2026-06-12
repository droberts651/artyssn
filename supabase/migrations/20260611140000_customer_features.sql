-- ── wishlists ─────────────────────────────────────────────────────────────
CREATE TABLE public.wishlists (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id    UUID        NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_id)
);

ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users manage own wishlist"
  ON public.wishlists
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX wishlists_user_id_idx ON public.wishlists (user_id);

-- ── saved_searches ─────────────────────────────────────────────────────────
CREATE TABLE public.saved_searches (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query      TEXT        NOT NULL,
  filters    JSONB       NOT NULL DEFAULT '{}',
  label      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users manage own saved searches"
  ON public.saved_searches
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX saved_searches_user_id_idx ON public.saved_searches (user_id);

-- ── artist_follows ─────────────────────────────────────────────────────────
CREATE TABLE public.artist_follows (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_id UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  artist_id   UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (follower_id, artist_id),
  CHECK (follower_id <> artist_id)
);

ALTER TABLE public.artist_follows ENABLE ROW LEVEL SECURITY;

-- Followers manage their own rows
CREATE POLICY "users manage own follows"
  ON public.artist_follows
  FOR ALL
  USING (auth.uid() = follower_id)
  WITH CHECK (auth.uid() = follower_id);

-- Artists can read their own follower list (needed by notify-new-listing)
CREATE POLICY "artists can see own followers"
  ON public.artist_follows
  FOR SELECT
  USING (auth.uid() = artist_id);

CREATE INDEX artist_follows_follower_id_idx ON public.artist_follows (follower_id);
CREATE INDEX artist_follows_artist_id_idx   ON public.artist_follows (artist_id);
