-- self-service-mfa-reset previously removed a user's verified TOTP factor
-- from a bare aal1 (password-only) session, with no further proof — the
-- function's own comment even named the Supabase safeguard it was
-- deliberately routing around. Anyone who obtained a user's password (the
-- exact threat MFA exists for) could strip their MFA in one call.
--
-- This table backs a real second factor of proof: a single-use, short-lived
-- token emailed to the account's own registered address. Removing MFA now
-- requires demonstrating email access, not just the password — an attacker
-- with only a leaked/guessed password can no longer complete this alone.
--
-- No RLS policies — every access goes through the self-service-mfa-reset
-- (issues tokens) and confirm-mfa-reset (redeems them) edge functions using
-- the service role. Nothing here is meant to be reachable from the client
-- directly, on either factor.
create table public.mfa_reset_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  factor_id   uuid not null,
  token_hash  text not null,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

alter table public.mfa_reset_requests enable row level security;

-- Looked up by hash on every confirm attempt.
create index mfa_reset_requests_token_hash_idx on public.mfa_reset_requests (token_hash);
