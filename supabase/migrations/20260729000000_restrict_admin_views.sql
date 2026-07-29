-- Admin views in public.v_artists and public.v_orders join auth.users, which
-- Supabase's linter flags as a potential data exposure via PostgREST.
-- These views are admin-only and should never be reachable by the anon or
-- authenticated roles through the REST API. Restrict to service_role only
-- (edge functions using supabaseAdmin still have full access).

REVOKE SELECT ON public.v_artists FROM anon, authenticated;
REVOKE SELECT ON public.v_orders  FROM anon, authenticated;

GRANT SELECT ON public.v_artists TO service_role;
GRANT SELECT ON public.v_orders  TO service_role;
