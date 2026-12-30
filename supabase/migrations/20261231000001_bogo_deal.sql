-- "Buy one, get one X% off", set per shop. A NULL end date means it runs until
-- the artist turns it off.
ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS bogo_percent smallint CHECK (bogo_percent BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS bogo_ends_at timestamptz;

GRANT INSERT (bogo_percent, bogo_ends_at) ON public.artist_accounts TO anon, authenticated;
GRANT UPDATE (bogo_percent, bogo_ends_at) ON public.artist_accounts TO anon, authenticated;

-- Links the two order lines of a pair, so cancelling one returns the other to
-- the price it would have cost on its own.
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS deal_group uuid,
  ADD COLUMN IF NOT EXISTS deal_standalone_cents integer;

-- Computed field: the active deal for an item, or NULL if it doesn't qualify.
CREATE OR REPLACE FUNCTION public.bogo_percent(item public.items)
RETURNS smallint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT a.bogo_percent
  FROM public.artist_accounts a
  WHERE a.user_id = item.artist_id
    AND (a.bogo_ends_at IS NULL OR a.bogo_ends_at > now())
    AND item.is_addon IS NOT TRUE
    AND item.status NOT IN ('sold', 'sold_out')
$$;

GRANT EXECUTE ON FUNCTION public.bogo_percent(public.items) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
