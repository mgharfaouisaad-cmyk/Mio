-- GENESIS CORE — initial isolated data model. Apply ONLY to a new dedicated Supabase project.
create extension if not exists pgcrypto;
create table if not exists public.gc_projects (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(trim(name)) between 1 and 120), description text not null default '',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.gc_dossiers (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.gc_projects(id) on delete cascade,
 title text not null check (char_length(trim(title)) between 1 and 180), summary text not null default '',
 status text not null default 'active' check (status in ('active','paused','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.gc_work_items (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.gc_projects(id) on delete cascade,
 dossier_id uuid references public.gc_dossiers(id) on delete set null,
 kind text not null check (kind in ('task','note','decision')),
 title text not null check (char_length(trim(title)) between 1 and 240), body text not null default '',
 status text not null default 'open' check (status in ('open','in_progress','done','archived')),
 source_label text not null default '', source_url text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.gc_memories (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.gc_projects(id) on delete cascade,
 content text not null check (char_length(trim(content)) between 1 and 12000),
 source_type text not null default 'user_input' check (source_type in ('user_input','document','conversation_excerpt','external_reference')),
 source_label text not null default '',
 confidence text not null default 'unverified' check (confidence in ('confirmed','probable','unverified','assumption')),
 verified_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.gc_documents (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.gc_projects(id) on delete cascade,
 dossier_id uuid references public.gc_dossiers(id) on delete set null, storage_path text not null unique,
 file_name text not null, mime_type text not null default 'application/octet-stream',
 byte_size bigint not null default 0 check (byte_size >= 0), extracted_text text, created_at timestamptz not null default now()
);
create table if not exists public.gc_activity (
 id bigint generated always as identity primary key, project_id uuid not null references public.gc_projects(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null, action text not null, entity_type text not null,
 entity_id uuid, summary text not null default '', created_at timestamptz not null default now()
);
create index if not exists gc_projects_owner_idx on public.gc_projects(owner_id);
create index if not exists gc_dossiers_project_idx on public.gc_dossiers(project_id);
create index if not exists gc_work_items_project_idx on public.gc_work_items(project_id,created_at desc);
create index if not exists gc_memories_project_idx on public.gc_memories(project_id,created_at desc);
create index if not exists gc_documents_project_idx on public.gc_documents(project_id,created_at desc);
create index if not exists gc_activity_project_idx on public.gc_activity(project_id,created_at desc);
create or replace function public.gc_is_project_owner(target_project uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.gc_projects p where p.id=target_project and p.owner_id=auth.uid()); $$;
alter table public.gc_projects enable row level security;
alter table public.gc_dossiers enable row level security;
alter table public.gc_work_items enable row level security;
alter table public.gc_memories enable row level security;
alter table public.gc_documents enable row level security;
alter table public.gc_activity enable row level security;
create policy "owners manage own projects" on public.gc_projects for all using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy "owners manage own dossiers" on public.gc_dossiers for all using(public.gc_is_project_owner(project_id)) with check(public.gc_is_project_owner(project_id));
create policy "owners manage own work items" on public.gc_work_items for all using(public.gc_is_project_owner(project_id)) with check(public.gc_is_project_owner(project_id));
create policy "owners manage own memories" on public.gc_memories for all using(public.gc_is_project_owner(project_id)) with check(public.gc_is_project_owner(project_id));
create policy "owners manage own documents" on public.gc_documents for all using(public.gc_is_project_owner(project_id)) with check(public.gc_is_project_owner(project_id));
create policy "owners read own activity" on public.gc_activity for select using(public.gc_is_project_owner(project_id));
create policy "owners add own activity" on public.gc_activity for insert with check(public.gc_is_project_owner(project_id) and (actor_id is null or actor_id=auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('genesis-core-private','genesis-core-private',false,26214400,array['application/pdf','image/jpeg','image/png','image/webp','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict(id) do nothing;
create policy "GENESIS CORE owners read private files" on storage.objects for select to authenticated using(bucket_id='genesis-core-private' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "GENESIS CORE owners upload private files" on storage.objects for insert to authenticated with check(bucket_id='genesis-core-private' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "GENESIS CORE owners delete private files" on storage.objects for delete to authenticated using(bucket_id='genesis-core-private' and (storage.foldername(name))[1]=auth.uid()::text);
