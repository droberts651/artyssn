-- =====================================================================
-- DOCUMENT messaging tables: conversations, messages
--
-- Both tables were created and have all policies exclusively via the
-- Supabase dashboard. These tables contain private user communications
-- (PII). All policies are correctly scoped to participants only.
-- =====================================================================


-- ── conversations ─────────────────────────────────────────────────────
-- One row per customer–artist pair. The front-end has two separate
-- message pages: /messages (customer view) and /artist/messages.
CREATE TABLE IF NOT EXISTS public.conversations (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id       UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE NO ACTION,
  customer_id     UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE NO ACTION,
  last_message    TEXT,
  last_message_at TIMESTAMPTZ DEFAULT now(),
  created_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (artist_id, customer_id)
);

CREATE INDEX IF NOT EXISTS conversations_artist_id_idx   ON public.conversations (artist_id);
CREATE INDEX IF NOT EXISTS conversations_customer_id_idx ON public.conversations (customer_id);

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'conversations'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.conversations', pol);
  END LOOP;
END $$;

-- Only the customer initiates a conversation thread.
CREATE POLICY "customers create conversations"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid());

-- Both parties can read the conversation.
CREATE POLICY "participants view conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING (artist_id = auth.uid() OR customer_id = auth.uid());

-- Both parties can update (e.g., updating last_message / last_message_at
-- as a denormalised cache when a new message is sent).
CREATE POLICY "participants update conversations"
  ON public.conversations FOR UPDATE TO authenticated
  USING (artist_id = auth.uid() OR customer_id = auth.uid());


-- ── messages ──────────────────────────────────────────────────────────
-- Individual messages within a conversation thread.
CREATE TABLE IF NOT EXISTS public.messages (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID        NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE NO ACTION,
  body            TEXT        NOT NULL,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation_id_idx ON public.messages (conversation_id);
CREATE INDEX IF NOT EXISTS messages_sender_id_idx       ON public.messages (sender_id);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'messages'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.messages', pol);
  END LOOP;
END $$;

-- A participant can only send messages within conversations they belong to.
CREATE POLICY "participants send messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.conversations
      WHERE conversations.id = messages.conversation_id
        AND (conversations.artist_id = auth.uid()
             OR conversations.customer_id = auth.uid())
    )
  );

-- Only conversation participants can read messages.
CREATE POLICY "participants view messages"
  ON public.messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations
      WHERE conversations.id = messages.conversation_id
        AND (conversations.artist_id = auth.uid()
             OR conversations.customer_id = auth.uid())
    )
  );

-- Either participant can mark messages as read (update read_at).
CREATE POLICY "participants mark messages read"
  ON public.messages FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations
      WHERE conversations.id = messages.conversation_id
        AND (conversations.artist_id = auth.uid()
             OR conversations.customer_id = auth.uid())
    )
  );
