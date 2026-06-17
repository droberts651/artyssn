export type Handler = (req: Request) => Response | Promise<Response>;

// No-op in tests: the handler is exported from each function module and
// called directly, so serve() starting a real HTTP listener is unwanted.
export function serve(_handler: Handler): void {}
