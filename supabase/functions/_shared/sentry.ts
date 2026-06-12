// Lightweight Sentry reporter for Deno edge functions.
// Uses the Sentry Store HTTP API — no SDK dependency required.
// Set SENTRY_DSN in Supabase secrets: supabase secrets set SENTRY_DSN=https://...

const DSN = Deno.env.get("SENTRY_DSN");

function parseStack(stack: string | undefined): unknown[] {
  if (!stack) return [];
  return stack
    .split("\n")
    .slice(1)
    .map((line) => {
      const m = line.trim().match(/^at\s+(?:(.+?)\s+\()?(.*?)(?::(\d+))?(?::(\d+))?\)?$/);
      if (!m) return null;
      return {
        function: m[1] || "<anonymous>",
        filename: m[2] || "<unknown>",
        lineno: m[3] ? parseInt(m[3]) : undefined,
        colno: m[4] ? parseInt(m[4]) : undefined,
      };
    })
    .filter(Boolean)
    .reverse(); // Sentry expects innermost frame last
}

export async function captureException(
  err: unknown,
  context?: { function?: string; [key: string]: unknown },
): Promise<void> {
  if (!DSN) return;
  try {
    const url = new URL(DSN);
    const projectId = url.pathname.replace(/^\//, "");
    const storeUrl = `${url.protocol}//${url.host}/api/${projectId}/store/`;
    const error = err instanceof Error ? err : new Error(String(err));
    const { function: fn, ...extra } = context ?? {};
    await fetch(storeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${url.username}`,
      },
      body: JSON.stringify({
        platform: "javascript",
        level: "error",
        server_name: "supabase-edge",
        ...(fn ? { tags: { edge_function: fn } } : {}),
        ...(Object.keys(extra).length > 0 ? { extra } : {}),
        exception: {
          values: [{
            type: error.name,
            value: error.message,
            stacktrace: { frames: parseStack(error.stack) },
          }],
        },
      }),
    });
  } catch {
    // Never let Sentry reporting break the function
  }
}
