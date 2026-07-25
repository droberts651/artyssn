ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS default_tax_category TEXT DEFAULT 'general';
