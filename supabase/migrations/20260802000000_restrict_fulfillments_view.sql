-- 20260729000000_restrict_admin_views.sql locked down v_artists and v_orders
-- after Supabase's linter flagged their auth.users join as exposed via
-- PostgREST, but missed the third admin view from the same original
-- migration (20260723000002_admin_views.sql) — v_order_fulfillments has the
-- identical auth.users join and was left reachable by anon/authenticated.

REVOKE SELECT ON public.v_order_fulfillments FROM anon, authenticated;

GRANT SELECT ON public.v_order_fulfillments TO service_role;
