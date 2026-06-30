ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS stripe_fee_cents INTEGER;

COMMENT ON COLUMN public.transactions.stripe_fee_cents IS
  'The actual fee Stripe charged on this transaction, captured from the
   balance_transaction object on the payment_intent.succeeded webhook event.
   Null until the webhook confirms the charge (process-payment cannot know
   this value at intent-creation time — only the webhook, after settlement,
   has the real figure).';
