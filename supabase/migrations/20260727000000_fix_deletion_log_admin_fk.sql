-- admin_id on both audit tables was referencing auth.users(id), which is not in
-- PostgREST's public schema cache. Embedded selects like admin:admin_id(full_name)
-- returned PGRST200 "relationship not found", silently nulling out data. Re-point
-- to profiles(id) — same UUIDs, public schema, PostgREST can navigate it.

ALTER TABLE public.account_deletion_log
  DROP CONSTRAINT IF EXISTS account_deletion_log_admin_id_fkey;
ALTER TABLE public.account_deletion_log
  ADD CONSTRAINT account_deletion_log_admin_id_fkey
  FOREIGN KEY (admin_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.account_deletion_notes
  DROP CONSTRAINT IF EXISTS account_deletion_notes_admin_id_fkey;
ALTER TABLE public.account_deletion_notes
  ADD CONSTRAINT account_deletion_notes_admin_id_fkey
  FOREIGN KEY (admin_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
