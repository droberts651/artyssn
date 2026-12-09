-- Supabase stops auto-granting Data API access on new public tables (2026-10-30).
-- Restore the previous behavior for every table created later by this role, so
-- fresh projects, preview branches and `supabase db reset` match production.
-- Sorted first so it applies before the baseline schema.
alter default privileges for role postgres in schema public
  grant select, insert, update, delete, references, trigger, truncate on tables to anon;
alter default privileges for role postgres in schema public
  grant select, insert, update, delete, references, trigger, truncate on tables to authenticated;
alter default privileges for role postgres in schema public
  grant all on tables to service_role;
