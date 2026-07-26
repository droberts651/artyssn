export type Handler = (req: Request) => Response | Promise<Response>;

let _capturedHandler: Handler | null = null;

// In tests, serve() captures the handler instead of starting an HTTP listener.
// Modules that export a named `handler` function are called directly (process-payment,
// buy-shipping-label, etc.).  Modules that only call serve() and export nothing
// (stripe-webhook, easypost-webhook) are tested by importing the module for the
// side effect and then calling getHandler().
export function serve(handler: Handler): void {
  _capturedHandler = handler;
}

export function getHandler(): Handler {
  if (!_capturedHandler) {
    throw new Error(
      "[server mock] No handler registered — import the function module before calling getHandler()",
    );
  }
  return _capturedHandler;
}
