ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS tax_category TEXT DEFAULT 'general';
