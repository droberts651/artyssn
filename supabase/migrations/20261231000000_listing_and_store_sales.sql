-- Percentage-off sales, per listing and store-wide. A NULL end date means the
-- sale runs until the artist turns it off.
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS sale_percent smallint CHECK (sale_percent BETWEEN 1 AND 90),
  ADD COLUMN IF NOT EXISTS sale_ends_at timestamptz;

ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS store_sale_percent smallint CHECK (store_sale_percent BETWEEN 1 AND 90),
  ADD COLUMN IF NOT EXISTS store_sale_ends_at timestamptz;

-- artist_accounts has column-level write grants (20260917000002).
GRANT INSERT (store_sale_percent, store_sale_ends_at) ON public.artist_accounts TO anon, authenticated;
GRANT UPDATE (store_sale_percent, store_sale_ends_at) ON public.artist_accounts TO anon, authenticated;

-- Computed field (select "sale_price" on items): the single source of truth for
-- what a buyer pays. Both discounts stack; add-ons skip the store-wide sale.
CREATE OR REPLACE FUNCTION public.sale_price(item public.items)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN item.status IN ('sold', 'sold_out') THEN item.price::numeric
    ELSE round(
      item.price::numeric
      * (100 - CASE
          WHEN item.sale_ends_at IS NULL OR item.sale_ends_at > now()
          THEN COALESCE(item.sale_percent, 0)
          ELSE 0
        END)
      * (100 - CASE
          WHEN item.is_addon THEN 0
          ELSE COALESCE((
            SELECT a.store_sale_percent
            FROM public.artist_accounts a
            WHERE a.user_id = item.artist_id
              AND (a.store_sale_ends_at IS NULL OR a.store_sale_ends_at > now())
          ), 0)
        END)
      / 10000.0,
      2
    )
  END
$$;

GRANT EXECUTE ON FUNCTION public.sale_price(public.items) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
