-- Lightweight self-hosted pageview tracking, feeding the admin dashboard's Traffic tab.
-- visitor_id is a random UUID generated client-side and stored in sessionStorage (not a
-- cookie, cleared when the tab closes) — good enough to count "unique visitors" per
-- session without tracking anyone across visits.
CREATE TABLE public.page_views (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  path       TEXT NOT NULL,
  referrer   TEXT,
  visitor_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;

-- Every visitor (including anonymous, logged-out ones) needs to log a pageview.
CREATE POLICY "anyone can log a page view"
  ON public.page_views
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY "admins can read page views"
  ON public.page_views
  FOR SELECT
  USING (is_admin());

CREATE INDEX page_views_created_at_idx ON public.page_views (created_at DESC);
CREATE INDEX page_views_path_idx ON public.page_views (path);
