export interface TransferParams {
  amount: number;
  currency: string;
  destination: string;
  description: string;
  metadata?: Record<string, string>;
}

export interface TransferCall {
  params: TransferParams;
  idempotencyKey: string;
}

export interface PaymentIntentParams {
  amount: number;
  currency: string;
  automatic_payment_methods?: { enabled: boolean };
  metadata?: Record<string, string>;
}

export interface RefundCall {
  params: { payment_intent: string; amount?: number };
  idempotencyKey?: string;
}

export const stripeRecorder = {
  paymentIntentCalls: [] as PaymentIntentParams[],
  transferCalls: [] as TransferCall[],
  createLoginLinkCalls: [] as string[],
  refundCalls: [] as RefundCall[],
  paymentIntentCancelCalls: [] as string[],
  reset(): void {
    this.paymentIntentCalls.splice(0);
    this.transferCalls.splice(0);
    this.createLoginLinkCalls.splice(0);
    this.refundCalls.splice(0);
    this.paymentIntentCancelCalls.splice(0);
    _webhookEvent = null;
    _webhookError = null;
    _chargesResult = [];
    _balanceTxFee = null;
    _loginLinkUrl = "https://connect.stripe.com/express/test_login_link";
    _loginLinkError = null;
    _piRetrieveResult = { status: "succeeded" };
    _refundError = null;
  },
};

let _piRetrieveResult: { status: string } = { status: "succeeded" };
let _refundError: Error | null = null;

export function setPaymentIntentRetrieveResult(status: string): void {
  _piRetrieveResult = { status };
}

export function setRefundError(e: Error | null): void {
  _refundError = e;
}

let _transferError: Error | null = null;
let _loginLinkUrl: string | null = "https://connect.stripe.com/express/test_login_link";
let _loginLinkError: Error | null = null;

export function setLoginLinkUrl(url: string | null): void {
  _loginLinkUrl = url;
}

export function setLoginLinkError(e: Error | null): void {
  _loginLinkError = e;
}

// ── Webhook / charges / balance-transaction configurators ─────────────────────
// These are read by the Stripe class instances created per-request inside the
// stripe-webhook handler.  Set them before each test that exercises those paths.

let _webhookEvent: unknown = null;
let _webhookError: Error | null = null;
let _chargesResult: unknown[] = [];
let _balanceTxFee: number | null = null;

export function setTransferError(e: Error | null): void {
  _transferError = e;
}

export function setWebhookEvent(event: unknown): void {
  _webhookEvent = event;
  _webhookError = null;
}

export function setWebhookError(e: Error): void {
  _webhookError = e;
  _webhookEvent = null;
}

export function setChargesResult(charges: unknown[]): void {
  _chargesResult = charges;
}

export function setBalanceTxFee(fee: number | null): void {
  _balanceTxFee = fee;
}

export default class Stripe {
  paymentIntents = {
    create: async (
      params: PaymentIntentParams,
    ): Promise<{ id: string; client_secret: string }> => {
      stripeRecorder.paymentIntentCalls.push(params);
      return { id: "pi_test123", client_secret: "pi_test123_secret_test" };
    },
    retrieve: async (_id: string): Promise<{ status: string }> => {
      return _piRetrieveResult;
    },
    cancel: async (id: string): Promise<{ id: string }> => {
      stripeRecorder.paymentIntentCancelCalls.push(id);
      return { id };
    },
  };

  refunds = {
    create: async (
      params: { payment_intent: string; amount?: number },
      opts?: { idempotencyKey?: string },
    ): Promise<{ id: string; amount: number }> => {
      if (_refundError) throw _refundError;
      stripeRecorder.refundCalls.push({ params, idempotencyKey: opts?.idempotencyKey });
      return { id: `re_test_${stripeRecorder.refundCalls.length}`, amount: params.amount ?? 5000 };
    },
  };

  transfers = {
    create: async (
      params: TransferParams,
      opts: { idempotencyKey: string },
    ): Promise<{ id: string }> => {
      if (_transferError) throw _transferError;
      stripeRecorder.transferCalls.push({ params, idempotencyKey: opts.idempotencyKey });
      return { id: "tr_test_123" };
    },
  };

  webhooks = {
    constructEventAsync: async (
      _body: string,
      _sig: string,
      _secret: string,
    ): Promise<unknown> => {
      if (_webhookError) throw _webhookError;
      return _webhookEvent;
    },
  };

  charges = {
    list: async (_params: unknown): Promise<{ data: unknown[] }> => {
      return { data: _chargesResult };
    },
  };

  balanceTransactions = {
    retrieve: async (_id: string): Promise<{ fee: number | null }> => {
      return { fee: _balanceTxFee };
    },
  };

  accounts = {
    createLoginLink: async (accountId: string): Promise<{ url: string }> => {
      stripeRecorder.createLoginLinkCalls.push(accountId);
      if (_loginLinkError) throw _loginLinkError;
      return { url: _loginLinkUrl ?? "https://connect.stripe.com/express/test_login_link" };
    },
  };

  constructor(_key: string, _opts?: unknown) {}
}
