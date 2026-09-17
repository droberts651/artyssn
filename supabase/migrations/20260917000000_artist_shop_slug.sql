-- Gives every artist shop a URL-friendly slug derived from their store name
-- (e.g. "Jane's Pottery Studio" -> "janes-pottery-studio") so /artists/:id
-- can read as /artists/janes-pottery-studio instead of a raw UUID. store_name
-- is NOT NULL, so every artist_accounts row gets a slug; the app resolves
-- either a slug or a legacy UUID to the same artist (see
-- src/lib/artistIdentity.ts) and redirects old UUID links to the canonical
-- slug URL, so nothing already indexed or bookmarked breaks.
--
-- Deliberately generated once, on first assignment, and left alone after
-- that (see generate_artist_slug()'s `IF NEW.slug IS NOT NULL THEN RETURN`
-- guard) rather than regenerated on every store_name edit -- a renamed shop
-- keeping its original URL is far less disruptive than every rename
-- silently breaking links/bookmarks/SEO to that shop.

ALTER TABLE public.artist_accounts ADD COLUMN IF NOT EXISTS slug TEXT;

CREATE OR REPLACE FUNCTION public.generate_artist_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  base_slug TEXT;
  candidate TEXT;
  suffix INT := 1;
BEGIN
  IF NEW.slug IS NOT NULL THEN
    RETURN NEW;
  END IF;

  base_slug := lower(regexp_replace(coalesce(NEW.store_name, ''), '[^a-zA-Z0-9]+', '-', 'g'));
  base_slug := trim(both '-' from base_slug);
  IF base_slug = '' THEN
    base_slug := 'artist';
  END IF;

  candidate := base_slug;
  WHILE EXISTS (
    SELECT 1 FROM public.artist_accounts WHERE slug = candidate AND id <> NEW.id
  ) LOOP
    suffix := suffix + 1;
    candidate := base_slug || '-' || suffix;
  END LOOP;

  NEW.slug := candidate;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS artist_accounts_slug_trigger ON public.artist_accounts;
CREATE TRIGGER artist_accounts_slug_trigger
  BEFORE INSERT OR UPDATE ON public.artist_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_artist_slug();

-- Backfill existing rows through the same trigger/function (re-setting
-- store_name to itself fires the BEFORE UPDATE trigger without changing
-- data), so slug generation logic lives in exactly one place.
UPDATE public.artist_accounts SET store_name = store_name WHERE slug IS NULL;

ALTER TABLE public.artist_accounts ALTER COLUMN slug SET NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'artist_accounts_slug_unique'
  ) THEN
    ALTER TABLE public.artist_accounts ADD CONSTRAINT artist_accounts_slug_unique UNIQUE (slug);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS artist_accounts_slug_idx ON public.artist_accounts (slug);

COMMENT ON COLUMN public.artist_accounts.slug IS
  'URL slug for /artists/:id, derived once from store_name at first save. Public: same read policy as the rest of this row.';
