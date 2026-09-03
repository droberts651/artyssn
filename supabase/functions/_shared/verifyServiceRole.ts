// For edge functions that should only ever be called by trusted server-side
// callers — a Postgres database webhook trigger, or another edge function —
// never directly by a user's browser. verify_jwt=true (the platform gateway
// default, since these aren't in config.toml) only checks that the bearer
// token is *some* valid Supabase JWT; the public anon key satisfies that, so
// it does nothing to keep out an arbitrary caller. This checks the token is
// specifically the service-role key, which only this project's own trusted
// callers ever hold.
export function verifyServiceRole(req: Request): boolean {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return !!serviceRoleKey && !!token && token === serviceRoleKey;
}
