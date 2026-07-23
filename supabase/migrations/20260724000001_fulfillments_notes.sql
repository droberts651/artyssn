-- Add per-artist notes to order_fulfillments.
-- Notes entered at checkout are now stored per-artist so each seller only
-- sees the message the customer wrote specifically for their items.
ALTER TABLE public.order_fulfillments
  ADD COLUMN IF NOT EXISTS notes TEXT;

-- artist_accounts has no public SELECT policy (only artists can read their
-- own row). The checkout page needs store_name to label per-artist note
-- fields. This SECURITY DEFINER function bypasses RLS and returns only
-- the store_name column — no sensitive financial or Stripe data exposed.
CREATE OR REPLACE FUNCTION public.get_store_names(p_user_ids uuid[])
RETURNS TABLE(user_id uuid, store_name text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT aa.user_id, aa.store_name
  FROM public.artist_accounts aa
  WHERE aa.user_id = ANY(p_user_ids);
$$;

GRANT EXECUTE ON FUNCTION public.get_store_names(uuid[]) TO anon, authenticated;
