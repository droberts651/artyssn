-- Add FK from order_items.artist_id to auth.users(id).
--
-- Background: artist_id previously had a FK to artist_accounts.id which was
-- dropped via the dashboard when the auth model was consolidated. The column
-- now stores auth.users.id directly. This constraint was verified clean
-- (0 orphaned rows) before being added.
--
-- ON DELETE SET NULL: if a user account is deleted their historical order
-- items are preserved for order integrity; artist_id just becomes NULL.

ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_artist_id_fkey
  FOREIGN KEY (artist_id) REFERENCES auth.users(id) ON DELETE SET NULL;
