-- Admin read access for the Messages tab (platform-wide response-time metrics).
-- conversations/messages RLS previously only allowed participants to read their
-- own threads (see 20260617000008_document_messaging_rls.sql) — admins had no
-- access at all.

CREATE POLICY "admin read conversations" ON public.conversations
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

-- Note: RLS cannot restrict access to individual columns, so this also grants
-- admins SELECT on messages.body. AdminMessagesTab.tsx / useAdminData.ts
-- intentionally never select or render `body` — only id, conversation_id,
-- sender_id, created_at. If stricter column-level separation is needed later,
-- query a view that omits `body` instead of the base table.
CREATE POLICY "admin read messages" ON public.messages
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));
