-- GENESIS CORE — Mio RLS init-plan optimization.
-- Keep the owner boundary unchanged while evaluating auth.uid() once per statement.

begin;

drop policy if exists mio_conversations_owner_all on mio.conversations;
create policy mio_conversations_owner_all on mio.conversations
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists mio_conversation_messages_owner_all on mio.conversation_messages;
create policy mio_conversation_messages_owner_all on mio.conversation_messages
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

commit;
