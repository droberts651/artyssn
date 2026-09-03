// For edge functions called by a Postgres database trigger (via net.http_post)
// rather than another edge function. A DB trigger can only embed a static
// literal value as its header — unlike a service-role bearer token read
// fresh from the environment on every call, that literal can silently go
// stale (e.g. if the project's API keys are ever rotated to a new format).
// A dedicated shared secret, fetched live from cron.job at trigger-fire time
// (see get_cron_secret() in 20260903000000_authenticate_notify_webhooks.sql),
// sidesteps that class of drift. Same secret/header as notify-new-application.
export function verifyCronSecret(req: Request): boolean {
  const provided = req.headers.get("x-cron-secret");
  const expected = Deno.env.get("CRON_SECRET");
  return !!expected && !!provided && provided === expected;
}
