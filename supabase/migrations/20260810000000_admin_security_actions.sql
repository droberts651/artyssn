CREATE TABLE IF NOT EXISTS public.admin_security_actions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  target_email    TEXT,
  action          TEXT NOT NULL CHECK (action IN (
                    'mfa_reset'   -- admin removed a user's enrolled MFA factor(s) server-side
                  )),
  reason          TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_security_actions_target_user_idx ON public.admin_security_actions(target_user_id);
CREATE INDEX IF NOT EXISTS admin_security_actions_created_at_idx  ON public.admin_security_actions(created_at DESC);
CREATE INDEX IF NOT EXISTS admin_security_actions_action_idx      ON public.admin_security_actions(action);

ALTER TABLE public.admin_security_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages admin security actions" ON public.admin_security_actions
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

COMMENT ON TABLE public.admin_security_actions IS
  'Append-only audit log of admin-initiated account security actions (e.g. resetting a user''s
   two-factor authentication when they cannot reach the self-service recovery flow). Kept
   separate from account_deletion_log — a different category of action with different
   action-type semantics. Never delete rows.';
