-- Mio request idempotency.
-- Apply only to the dedicated GENESIS/Mio schema after review.
-- Existing messages remain unchanged; only new messages carrying request_id are covered.

begin;

create unique index if not exists mio_conversation_messages_request_id_uidx
  on mio.conversation_messages (owner_id, (metadata ->> 'request_id'))
  where role = 'user' and metadata ? 'request_id';

commit;
