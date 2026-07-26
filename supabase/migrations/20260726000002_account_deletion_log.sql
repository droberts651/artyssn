CREATE TABLE IF NOT EXISTS public.account_deletion_log (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action          TEXT NOT NULL CHECK (action IN (
                    'soft_delete',  -- account deactivated (login banned, listings hidden)
                    'reactivate',   -- account reactivated (login restored)
                    'hard_delete'   -- account permanently purged
                  )),
  target_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_id        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reason          TEXT,
  -- Snapshot fields — survive hard delete since the auth row will be gone
  target_user_name  TEXT,
  target_user_email TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS acct_deletion_log_target_user_idx ON public.account_deletion_log(target_user_id);
CREATE INDEX IF NOT EXISTS acct_deletion_log_created_at_idx  ON public.account_deletion_log(created_at DESC);
CREATE INDEX IF NOT EXISTS acct_deletion_log_action_idx      ON public.account_deletion_log(action);

ALTER TABLE public.account_deletion_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages account deletion log" ON public.account_deletion_log
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

COMMENT ON TABLE public.account_deletion_log IS
  'Append-only audit log of account deactivation, reactivation, and permanent deletion actions.
   Snapshot fields (target_user_name, target_user_email) are written at action time so the
   record remains interpretable after hard deletes. Never delete rows.';

-- Notes attached to individual log entries
CREATE TABLE IF NOT EXISTS public.account_deletion_notes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  log_id     UUID NOT NULL REFERENCES public.account_deletion_log(id) ON DELETE CASCADE,
  admin_id   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  note       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS acct_deletion_notes_log_id_idx     ON public.account_deletion_notes(log_id);
CREATE INDEX IF NOT EXISTS acct_deletion_notes_created_at_idx ON public.account_deletion_notes(created_at DESC);

ALTER TABLE public.account_deletion_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages account deletion notes" ON public.account_deletion_notes
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

COMMENT ON TABLE public.account_deletion_notes IS
  'Admin-only notes appended to account_deletion_log entries. Append-only — never delete rows.';
