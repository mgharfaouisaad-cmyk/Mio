-- GENESIS EnterOS evidence-source registry v1.
-- Additive only: preserves existing source rows, owner RLS, and evidence payloads.
alter table public.enteros_sources
  add column if not exists source_key text,
  add column if not exists source_status text not null default 'registered',
  add column if not exists collection_method text,
  add column if not exists access_scope text not null default 'owner_only',
  add column if not exists trust_score numeric(5,2),
  add column if not exists collected_at timestamptz,
  add column if not exists last_checked_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists content_hash text,
  add column if not exists verification_notes text;

alter table public.enteros_sources
  add constraint enteros_sources_status_check
  check (source_status in ('registered','accessible','unavailable','stale','blocked','verified'));

alter table public.enteros_sources
  add constraint enteros_sources_trust_score_check
  check (trust_score is null or (trust_score >= 0 and trust_score <= 100));

alter table public.enteros_sources
  add constraint enteros_sources_access_scope_check
  check (access_scope in ('owner_only','organization','public'));

create unique index if not exists enteros_sources_owner_key_uq
  on public.enteros_sources(owner_id, source_key)
  where source_key is not null;

create index if not exists enteros_sources_owner_status_idx
  on public.enteros_sources(owner_id, source_status, last_checked_at desc);

comment on column public.enteros_sources.source_key is
  'Stable owner-scoped identifier for a connector or evidence source; never store credentials here.';
comment on column public.enteros_sources.trust_score is
  'Evidence quality score from 0 to 100; null means not assessed, not zero.';
comment on column public.enteros_sources.content_hash is
  'Optional digest for change detection; do not store source contents or secrets in this field.';
comment on column public.enteros_sources.source_status is
  'Lifecycle status of the source connection/evidence, separate from the legacy verified flag.';

create or replace function public.enteros_source_readiness()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select pg_catalog.jsonb_build_object(
    'total', count(*),
    'by_status', coalesce(
      pg_catalog.jsonb_object_agg(s.source_status, s.status_count),
      '{}'::jsonb
    ),
    'verified', count(*) filter (where s.source_status = 'verified' or s.verified is true),
    'stale_or_expired', count(*) filter (
      where s.source_status = 'stale'
         or (s.expires_at is not null and s.expires_at <= pg_catalog.now())
    ),
    'unassessed_trust', count(*) filter (where s.trust_score is null),
    'checked_recently', count(*) filter (
      where s.last_checked_at >= pg_catalog.now() - interval '7 days'
    )
  )
  from (
    select source_status, verified, expires_at, trust_score, last_checked_at,
           count(*) over (partition by source_status) as status_count
    from public.enteros_sources
    where owner_id = (select auth.uid())
  ) s;
$function$;

revoke all on function public.enteros_source_readiness() from public, anon;
grant execute on function public.enteros_source_readiness() to authenticated;