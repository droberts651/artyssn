-- Separate the customer's claimed refund amount from the admin-approved amount.
-- claimed_refund_amount_cents is set when the return request is created (what the
-- customer is asking for). refund_amount_cents is only set once an admin approves.
ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS claimed_refund_amount_cents integer;
