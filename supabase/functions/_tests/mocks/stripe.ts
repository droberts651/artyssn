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

export const stripeRecorder = {
  paymentIntentCalls: [] as PaymentIntentParams[],
  transferCalls: [] as TransferCall[],
  reset(): void {
    this.paymentIntentCalls.splice(0);
    this.transferCalls.splice(0);
  },
};

let _transferError: Error | null = null;

export function setTransferError(e: Error | null): void {
  _transferError = e;
}

export default class Stripe {
  paymentIntents = {
    create: async (
      params: PaymentIntentParams,
    ): Promise<{ id: string; client_secret: string }> => {
      stripeRecorder.paymentIntentCalls.push(params);
      return { id: "pi_test123", client_secret: "pi_test123_secret_test" };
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

  constructor(_key: string, _opts?: unknown) {}
}
