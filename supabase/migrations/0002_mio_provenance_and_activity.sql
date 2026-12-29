-- GENESIS CORE — Mio provenance and append-only activity trail.
-- Apply only after 0001_genesis_core.sql, on the dedicated GENESIS CORE Supabase project.
begin;

alter table public.gc_work_items
  add column if not exists source_type text not null default 'user_input'
    check (source_type in ('user_input','document','conversation_excerpt','external_reference')),
  add column if not exists confidence text not null default 'unverified'
    check (confidence in ('confirmed','probable','unverified','assumption')),
  add column if not exists verification_status text not null default 'to_check'
    check (verification_status in ('verified','to_check','not_applicable'));

alter table public.gc_memories
  add column if not exists verification_status text not null default 'to_check'
    check (verification_status in ('verified','to_check','not_applicable')),
  add column if not exists source_url text;

create or replace function public.gc_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists gc_projects_touch_updated_at on public.gc_projects;
create trigger gc_projects_touch_updated_at before update on public.gc_projects
for each row execute function public.gc_touch_updated_at();

drop trigger if exists gc_dossiers_touch_updated_at on public.gc_dossiers;
create trigger gc_dossiers_touch_updated_at before update on public.gc_dossiers
for each row execute function public.gc_touch_updated_at();

drop trigger if exists gc_work_items_touch_updated_at on public.gc_work_items;
create trigger gc_work_items_touch_updated_at before update on public.gc_work_items
for each row execute function public.gc_touch_updated_at();

drop trigger if exists gc_memories_touch_updated_at on public.gc_memories;
create trigger gc_memories_touch_updated_at before update on public.gc_memories
for each row execute function public.gc_touch_updated_at();

create or replace function public.gc_record_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb;
  v_project_id uuid;
  v_entity_id uuid;
  v_summary text;
begin
  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
  else
    v_row := to_jsonb(new);
  end if;

  if tg_table_name = 'gc_projects' then
    v_project_id := (v_row ->> 'id')::uuid;
  else
    v_project_id := (v_row ->> 'project_id')::uuid;
  end if;
  v_entity_id := (v_row ->> 'id')::uuid;
  v_summary := tg_op || ' ' || tg_table_name || ' ' || coalesce(v_row ->> 'title', v_row ->> 'name', v_row ->> 'file_name', v_entity_id::text);

  -- A project deletion cascades to its activity rows; don't create a doomed event.
  if not (tg_table_name = 'gc_projects' and tg_op = 'DELETE') then
    insert into public.gc_activity(project_id, actor_id, action, entity_type, entity_id, summary)
    values (v_project_id, auth.uid(), lower(tg_op), tg_table_name, v_entity_id, left(v_summary, 500));
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists gc_projects_activity on public.gc_projects;
create trigger gc_projects_activity after insert or update on public.gc_projects
for each row execute function public.gc_record_activity();

drop trigger if exists gc_dossiers_activity on public.gc_dossiers;
create trigger gc_dossiers_activity after insert or update or delete on public.gc_dossiers
for each row execute function public.gc_record_activity();

drop trigger if exists gc_work_items_activity on public.gc_work_items;
create trigger gc_work_items_activity after insert or update or delete on public.gc_work_items
for each row execute function public.gc_record_activity();

drop trigger if exists gc_memories_activity on public.gc_memories;
create trigger gc_memories_activity after insert or update or delete on public.gc_memories
for each row execute function public.gc_record_activity();

drop trigger if exists gc_documents_activity on public.gc_documents;
create trigger gc_documents_activity after insert or update or delete on public.gc_documents
for each row execute function public.gc_record_activity();

commit;
