-- Mio durable conversation history.
-- This migration is intentionally committed to the mio-core branch only.
-- Review and apply explicitly to the GENESIS/Mio Supabase project; do not apply to other projects.

begin;

create table if not exists mio.conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 240),
  status text not null default 'active'
    check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  constraint mio_conversations_project_owner_fk
    foreign key (project_id, owner_id)
    references mio.projects(id, owner_id) on delete set null (project_id)
);

create table if not exists mio.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 12000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint mio_conversation_messages_owner_fk
    foreign key (conversation_id, owner_id)
    references mio.conversations(id, owner_id) on delete cascade
);

create index if not exists mio_conversations_owner_updated_idx
  on mio.conversations(owner_id, updated_at desc);
create index if not exists mio_conversations_project_updated_idx
  on mio.conversations(project_id, updated_at desc);
create index if not exists mio_conversation_messages_thread_idx
  on mio.conversation_messages(conversation_id, created_at asc);

create or replace function mio.touch_conversation_updated_at()
returns trigger
language plpgsql
set search_path = mio
as $$
begin
  update mio.conversations
     set updated_at = now()
   where id = new.conversation_id and owner_id = new.owner_id;
  return new;
end;
$$;

drop trigger if exists mio_conversation_message_touch on mio.conversation_messages;
create trigger mio_conversation_message_touch
after insert on mio.conversation_messages
for each row execute function mio.touch_conversation_updated_at();

alter table mio.conversations enable row level security;
alter table mio.conversation_messages enable row level security;

drop policy if exists mio_conversations_owner_all on mio.conversations;
create policy mio_conversations_owner_all on mio.conversations
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists mio_conversation_messages_owner_all on mio.conversation_messages;
create policy mio_conversation_messages_owner_all on mio.conversation_messages
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

grant select, insert, update, delete on mio.conversations to authenticated;
grant select, insert, update, delete on mio.conversation_messages to authenticated;

commit;
