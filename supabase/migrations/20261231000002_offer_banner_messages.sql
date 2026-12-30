-- Optional shop-banner wording for each offer; NULL shows the default text.
ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS store_sale_message text CHECK (char_length(store_sale_message) <= 80),
  ADD COLUMN IF NOT EXISTS bogo_message text CHECK (char_length(bogo_message) <= 80);

GRANT INSERT (store_sale_message, bogo_message) ON public.artist_accounts TO anon, authenticated;
GRANT UPDATE (store_sale_message, bogo_message) ON public.artist_accounts TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
