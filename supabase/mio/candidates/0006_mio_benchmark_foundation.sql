-- CANDIDATE ONLY — Mio Benchmark isolated persistence foundation.
-- DO NOT APPLY to Supabase without a separate reviewed and authorized change.
-- This is not production-ready: lifecycle/methodology gates still need DB-level
-- enforcement or restricted write paths before authenticated DML is enabled.
-- All rows remain in schema mio and are scoped by owner_id.
begin;

create table mio.benchmark_studies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  description text not null default '',
  catalog_version text not null,
  industry_code text,
  country_code text,
  visibility text not null check (visibility in ('private', 'aggregated')),
  status text not null default 'draft'
    check (status in ('draft', 'collecting', 'analyzing', 'published', 'archived')),
  period_start date,
  period_end date,
  minimum_cohort_size integer not null default 10 check (minimum_cohort_size >= 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mio_benchmark_studies_period_ck
    check (period_start is null or period_end is null or period_start <= period_end),
  constraint mio_benchmark_studies_id_owner_uq unique (id, owner_id),
  constraint mio_benchmark_studies_project_owner_fk
    foreign key (project_id, owner_id) references mio.projects(id, owner_id)
    on delete set null (project_id)
);

create table mio.benchmark_subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 180),
  industry_code text,
  country_code text,
  size_band text,
  currency text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mio_benchmark_subjects_id_owner_uq unique (id, owner_id)
);

create table mio.benchmark_study_subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  subject_id uuid not null,
  participation_status text not null default 'invited'
    check (participation_status in ('invited', 'active', 'completed', 'withdrawn')),
  participation_consent_status text not null default 'pending'
    check (participation_consent_status in ('pending', 'accepted', 'declined', 'withdrawn')),
  consent_to_aggregate boolean not null default false,
  consent_version text,
  invitation_token_hash text,
  invitation_expires_at timestamptz,
  invitation_used_at timestamptz,
  invited_at timestamptz,
  accepted_at timestamptz,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mio_benchmark_study_subjects_id_study_owner_uq unique (id, study_id, owner_id),
  constraint mio_benchmark_study_subjects_study_subject_uq unique (study_id, subject_id),
  constraint mio_benchmark_study_subjects_invite_hash_uq unique (invitation_token_hash),
  constraint mio_benchmark_study_subjects_study_owner_fk
    foreign key (study_id, owner_id) references mio.benchmark_studies(id, owner_id) on delete cascade,
  constraint mio_benchmark_study_subjects_subject_owner_fk
    foreign key (subject_id, owner_id) references mio.benchmark_subjects(id, owner_id) on delete restrict,
  constraint mio_benchmark_study_subjects_invite_ck
    check (invitation_token_hash is null or invitation_token_hash ~ '^[0-9a-f]{64}$'),
  constraint mio_benchmark_study_subjects_aggregation_consent_ck
    check (not consent_to_aggregate or participation_consent_status = 'accepted'),
  constraint mio_benchmark_study_subjects_active_consent_ck
    check (participation_status not in ('active', 'completed') or participation_consent_status = 'accepted'),
  constraint mio_benchmark_study_subjects_withdrawal_ck
    check (participation_status <> 'withdrawn' or participation_consent_status = 'withdrawn'),
  constraint mio_benchmark_study_subjects_consent_version_ck
    check (participation_consent_status <> 'accepted' or consent_version is not null)
);

create table mio.benchmark_observations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  study_subject_id uuid not null,
  request_id uuid,
  metric_code text not null,
  catalog_version text not null,
  metric_definition_version integer not null check (metric_definition_version > 0),
  numeric_value numeric not null
    check (numeric_value > '-Infinity'::numeric and numeric_value < 'Infinity'::numeric),
  period_start date not null,
  period_end date not null,
  dimensions jsonb not null default '{}'::jsonb check (jsonb_typeof(dimensions) = 'object'),
  dimension_key text not null,
  source_title text not null check (char_length(btrim(source_title)) between 1 and 200),
  source_url text not null check (char_length(source_url) between 1 and 2048),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified', 'rejected')),
  review_note text,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mio_benchmark_observations_period_ck check (period_start <= period_end),
  constraint mio_benchmark_observations_id_study_owner_uq unique (id, study_id, owner_id),
  constraint mio_benchmark_observations_study_subject_fk
    foreign key (study_subject_id, study_id, owner_id)
    references mio.benchmark_study_subjects(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_observations_subject_metric_period_dimension_uq
    unique (study_subject_id, metric_code, period_start, period_end, dimension_key),
  constraint mio_benchmark_observations_source_url_ck
    check (source_url ~* '^https?://'),
  constraint mio_benchmark_observations_review_ck
    check (
      (verification_status = 'unverified'
        and reviewed_by is null and reviewed_at is null and review_note is null)
      or (verification_status in ('verified', 'rejected')
        and reviewed_by is not null and reviewed_at is not null and review_note is not null
        and char_length(btrim(review_note)) between 12 and 2000)
    )
);

create table mio.benchmark_analysis_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  run_id uuid not null default gen_random_uuid(),
  input_fingerprint text not null check (input_fingerprint ~ '^[0-9a-f]{64}$'),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'failed')),
  methodology_versions jsonb not null default '{}'::jsonb
    check (jsonb_typeof(methodology_versions) = 'object'),
  summary jsonb not null default '{}'::jsonb check (jsonb_typeof(summary) = 'object'),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint mio_benchmark_analysis_runs_id_study_owner_uq unique (id, study_id, owner_id),
  constraint mio_benchmark_analysis_runs_run_uq unique (study_id, run_id, owner_id),
  constraint mio_benchmark_analysis_runs_study_owner_fk
    foreign key (study_id, owner_id) references mio.benchmark_studies(id, owner_id) on delete cascade,
  constraint mio_benchmark_analysis_runs_completion_ck
    check ((status = 'completed' and completed_at is not null) or status <> 'completed')
);

create table mio.benchmark_aggregate_slices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  metric_code text not null,
  catalog_version text not null,
  metric_definition_version integer not null check (metric_definition_version > 0),
  period_start date not null,
  period_end date not null,
  dimension_key text not null,
  industry_code text,
  country_code text,
  size_band text,
  currency text,
  cohort_size integer not null check (cohort_size >= 10),
  cohort_fingerprint text not null check (cohort_fingerprint ~ '^[0-9a-f]{32}$'),
  mean_value numeric not null,
  median_value numeric not null,
  percentile_25 numeric not null,
  percentile_75 numeric not null,
  percentile_90 numeric not null,
  standard_deviation numeric,
  methodology_version text not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  constraint mio_benchmark_aggregate_slices_period_ck check (period_start <= period_end),
  constraint mio_benchmark_aggregate_slices_values_ck check (
    mean_value > '-Infinity'::numeric and mean_value < 'Infinity'::numeric
    and median_value > '-Infinity'::numeric and median_value < 'Infinity'::numeric
    and percentile_25 > '-Infinity'::numeric and percentile_25 < 'Infinity'::numeric
    and percentile_75 > '-Infinity'::numeric and percentile_75 < 'Infinity'::numeric
    and percentile_90 > '-Infinity'::numeric and percentile_90 < 'Infinity'::numeric
    and percentile_25 <= median_value and median_value <= percentile_75 and percentile_75 <= percentile_90
    and (standard_deviation is null or (standard_deviation >= 0 and standard_deviation < 'Infinity'::numeric))
  ),
  constraint mio_benchmark_aggregate_slices_id_study_owner_uq unique (id, study_id, owner_id),
  constraint mio_benchmark_aggregate_slices_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_aggregate_slices_publication_ck
    check ((status = 'draft' and published_at is null) or (status = 'published' and published_at is not null)),
  constraint mio_benchmark_aggregate_slices_slice_uq
    unique nulls not distinct (
      analysis_run_id, metric_code, period_start, period_end, dimension_key,
      industry_code, country_code, size_band, currency
    )
);

create table mio.benchmark_subject_scores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  study_subject_id uuid not null,
  metric_code text not null,
  catalog_version text not null,
  metric_definition_version integer not null check (metric_definition_version > 0),
  period_start date not null,
  period_end date not null,
  dimension_key text not null,
  observed_value numeric not null check (observed_value > '-Infinity'::numeric and observed_value < 'Infinity'::numeric),
  peer_count integer not null check (peer_count >= 10),
  percentile_rank numeric not null check (percentile_rank between 0 and 100),
  performance_score numeric check (performance_score between 0 and 100),
  comparison_median numeric not null
    check (comparison_median > '-Infinity'::numeric and comparison_median < 'Infinity'::numeric),
  gap_from_median_pct numeric
    check (gap_from_median_pct is null or (gap_from_median_pct > '-Infinity'::numeric and gap_from_median_pct < 'Infinity'::numeric)),
  metric_direction text not null
    check (metric_direction in ('higher_is_better', 'lower_is_better', 'target_range')),
  methodology_version text not null,
  created_at timestamptz not null default now(),
  constraint mio_benchmark_subject_scores_period_ck check (period_start <= period_end),
  constraint mio_benchmark_subject_scores_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_subject_scores_subject_fk
    foreign key (study_subject_id, study_id, owner_id)
    references mio.benchmark_study_subjects(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_subject_scores_slice_uq
    unique (analysis_run_id, study_subject_id, metric_code, period_start, period_end, dimension_key)
);

create table mio.benchmark_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  input_fingerprint text not null check (input_fingerprint ~ '^[0-9a-f]{64}$'),
  status text not null default 'not_started'
    check (status in ('not_started', 'running', 'failed', 'completed')),
  storage_path text,
  checksum text,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mio_benchmark_reports_id_study_owner_uq unique (id, study_id, owner_id),
  constraint mio_benchmark_reports_id_run_study_owner_uq unique (id, analysis_run_id, study_id, owner_id),
  constraint mio_benchmark_reports_run_uq unique (analysis_run_id, owner_id),
  constraint mio_benchmark_reports_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_reports_storage_path_ck
    check (
      storage_path is null
      or storage_path ~ (
        '^' || owner_id::text || '/' || study_id::text || '/' || analysis_run_id::text
        || '/[A-Za-z0-9][A-Za-z0-9._-]{0,199}
    check (
      status <> 'completed'
      or (
        storage_path is not null and char_length(btrim(storage_path)) > 0
        and checksum ~ '^[0-9a-f]{64}$'
      )
    )
);

create table mio.benchmark_publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  report_id uuid,
  input_fingerprint text not null check (input_fingerprint ~ '^[0-9a-f]{64}$'),
  idempotency_key_hash text not null check (idempotency_key_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending'
    check (status in ('pending', 'running', 'failed', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mio_benchmark_publications_key_uq unique (owner_id, study_id, idempotency_key_hash),
  constraint mio_benchmark_publications_study_owner_fk
    foreign key (study_id, owner_id) references mio.benchmark_studies(id, owner_id) on delete cascade,
  constraint mio_benchmark_publications_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_publications_report_fk
    foreign key (report_id, analysis_run_id, study_id, owner_id)
    references mio.benchmark_reports(id, analysis_run_id, study_id, owner_id) on delete restrict,
  constraint mio_benchmark_publications_status_ck
    check (
      (status = 'published' and published_at is not null and report_id is not null)
      or (status <> 'published' and published_at is null)
    )
);

create index mio_benchmark_studies_owner_project_status_idx
  on mio.benchmark_studies(owner_id, project_id, status, updated_at desc);
create index mio_benchmark_study_subjects_owner_study_status_idx
  on mio.benchmark_study_subjects(owner_id, study_id, participation_status);
create index mio_benchmark_observations_owner_study_metric_period_idx
  on mio.benchmark_observations(owner_id, study_id, metric_code, period_start, period_end);
create unique index mio_benchmark_observations_owner_request_uidx
  on mio.benchmark_observations(owner_id, request_id)
  where request_id is not null;
create index mio_benchmark_analysis_runs_owner_study_created_idx
  on mio.benchmark_analysis_runs(owner_id, study_id, created_at desc);
create index mio_benchmark_aggregate_slices_owner_study_run_status_idx
  on mio.benchmark_aggregate_slices(owner_id, study_id, analysis_run_id, status);
create index mio_benchmark_subject_scores_owner_study_run_idx
  on mio.benchmark_subject_scores(owner_id, study_id, analysis_run_id);
create index mio_benchmark_reports_owner_study_run_idx
  on mio.benchmark_reports(owner_id, study_id, analysis_run_id);
create index mio_benchmark_publications_owner_study_status_idx
  on mio.benchmark_publications(owner_id, study_id, status);


-- Recompute cohort_size from eligible source rows; never trust the submitted count.
create function mio.enforce_benchmark_aggregate_cohort()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  study_minimum integer;
  actual_cohort integer;
  actual_fingerprint text;
begin
  select s.minimum_cohort_size into study_minimum
  from mio.benchmark_studies s
  where s.id = new.study_id and s.owner_id = new.owner_id
  for update;

  if not found then
    raise exception using errcode = '23503', message = 'benchmark_cohort_study_missing';
  end if;

  select
    count(distinct ss.subject_id)::integer,
    md5(coalesce(string_agg(distinct ss.subject_id::text, ',' order by ss.subject_id::text), ''))
    into actual_cohort, actual_fingerprint
  from mio.benchmark_observations o
  join mio.benchmark_study_subjects ss
    on ss.id = o.study_subject_id
    and ss.study_id = o.study_id
    and ss.owner_id = o.owner_id
  join mio.benchmark_subjects subject
    on subject.id = ss.subject_id
    and subject.owner_id = ss.owner_id
  where o.owner_id = new.owner_id
    and o.study_id = new.study_id
    and o.metric_code = new.metric_code
    and o.catalog_version = new.catalog_version
    and o.metric_definition_version = new.metric_definition_version
    and o.period_start = new.period_start
    and o.period_end = new.period_end
    and o.dimension_key = new.dimension_key
    and o.verification_status = 'verified'
    and ss.participation_status in ('active', 'completed')
    and ss.participation_consent_status = 'accepted'
    and ss.consent_to_aggregate is true
    and (new.industry_code is null or subject.industry_code = new.industry_code)
    and (new.country_code is null or subject.country_code = new.country_code)
    and (new.size_band is null or subject.size_band = new.size_band)
    and (new.currency is null or subject.currency = new.currency);

  if actual_cohort < greatest(10, study_minimum) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_cohort_below_privacy_threshold';
  end if;

  if tg_op = 'INSERT' then
    new.cohort_size := actual_cohort;
    new.cohort_fingerprint := actual_fingerprint;
  elsif old.cohort_size is distinct from actual_cohort
    or old.cohort_fingerprint is distinct from actual_fingerprint then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_cohort_changed_reanalysis_required';
  end if;

  return new;
end;
$mio$;

-- Freeze comparison dimensions after a subject has joined a study.
create function mio.prevent_benchmark_subject_profile_drift()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
begin
  if exists (
    select 1 from mio.benchmark_study_subjects ss
    where ss.subject_id = old.id and ss.owner_id = old.owner_id
  ) then
    raise exception using errcode = '23514', message = 'benchmark_subject_profile_linked_immutable';
  end if;
  return new;
end;
$mio$;

-- New lifecycle rows must begin in their single permitted initial state.
create function mio.enforce_benchmark_lifecycle_initial_state()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  row_data jsonb := to_jsonb(new);
  initial_status text;
  expected_status text;
  study_status text;
begin
  if tg_table_name <> 'benchmark_studies' and tg_table_name <> 'benchmark_subjects' then
    select s.status into study_status
    from mio.benchmark_studies s
    where s.id = (row_data ->> 'study_id')::uuid
      and s.owner_id = (row_data ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_lifecycle_study_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_study_subjects'
    and study_status not in ('draft', 'collecting') then
    raise exception using errcode = '23514', message = 'benchmark_participant_study_not_open';
  elsif tg_table_name = 'benchmark_observations' then
    if study_status <> 'collecting' or not exists (
      select 1 from mio.benchmark_study_subjects ss
      where ss.id = (row_data ->> 'study_subject_id')::uuid
        and ss.study_id = (row_data ->> 'study_id')::uuid
        and ss.owner_id = (row_data ->> 'owner_id')::uuid
        and ss.participation_status in ('active', 'completed')
        and ss.participation_consent_status = 'accepted'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_observation_participant_not_active_or_consented';
    end if;
  elsif tg_table_name = 'benchmark_analysis_runs' and study_status <> 'analyzing' then
    raise exception using errcode = '23514', message = 'benchmark_run_study_not_analyzing';
  elsif tg_table_name = 'benchmark_aggregate_slices' and not exists (
    select 1 from mio.benchmark_analysis_runs r
    where r.id = (row_data ->> 'analysis_run_id')::uuid
      and r.study_id = (row_data ->> 'study_id')::uuid
      and r.owner_id = (row_data ->> 'owner_id')::uuid
      and r.status = 'completed'
  ) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_run_not_completed';
  elsif tg_table_name = 'benchmark_reports' and not exists (
    select 1 from mio.benchmark_analysis_runs r
    where r.id = (row_data ->> 'analysis_run_id')::uuid
      and r.study_id = (row_data ->> 'study_id')::uuid
      and r.owner_id = (row_data ->> 'owner_id')::uuid
      and r.status = 'completed'
      and r.input_fingerprint = row_data ->> 'input_fingerprint'
  ) then
    raise exception using errcode = '23514', message = 'benchmark_report_run_not_completed';
  elsif tg_table_name = 'benchmark_publications' and study_status <> 'analyzing' then
    raise exception using errcode = '23514', message = 'benchmark_publication_study_not_analyzing';
  end if;

  if tg_table_name = 'benchmark_study_subjects' then
    perform 1 from mio.benchmark_subjects subject
    where subject.id = (row_data ->> 'subject_id')::uuid
      and subject.owner_id = (row_data ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_subject_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_studies' then
    initial_status := row_data ->> 'status';
    expected_status := 'draft';
  elsif tg_table_name = 'benchmark_study_subjects' then
    initial_status := row_data ->> 'participation_status';
    expected_status := 'invited';
  elsif tg_table_name = 'benchmark_observations' then
    initial_status := row_data ->> 'verification_status';
    expected_status := 'unverified';
  elsif tg_table_name = 'benchmark_analysis_runs' then
    initial_status := row_data ->> 'status';
    expected_status := 'queued';
  elsif tg_table_name = 'benchmark_aggregate_slices' then
    initial_status := row_data ->> 'status';
    expected_status := 'draft';
  elsif tg_table_name = 'benchmark_reports' then
    initial_status := row_data ->> 'status';
    expected_status := 'not_started';
  elsif tg_table_name = 'benchmark_publications' then
    initial_status := row_data ->> 'status';
    expected_status := 'pending';
  else
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_insert_table_unsupported';
  end if;

  if initial_status is distinct from expected_status then
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_initial_state_invalid';
  end if;
  return new;
end;
$mio$;

-- Enforce lifecycle transitions at the database boundary. This is an invoker
-- trigger: it adds no privilege escalation and does not grant table writes.
create function mio.enforce_benchmark_lifecycle_transition()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  old_row jsonb := to_jsonb(old);
  new_row jsonb := to_jsonb(new);
  old_status text := old_row ->> 'status';
  new_status text := new_row ->> 'status';
  transition_allowed boolean := false;
begin
  if tg_table_name <> 'benchmark_studies' then
    perform 1 from mio.benchmark_studies s
    where s.id = (new_row ->> 'study_id')::uuid
      and s.owner_id = (new_row ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_lifecycle_study_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_study_subjects' then
    old_status := old_row ->> 'participation_status';
    new_status := new_row ->> 'participation_status';
  elsif tg_table_name = 'benchmark_observations' then
    old_status := old_row ->> 'verification_status';
    new_status := new_row ->> 'verification_status';
  end if;

  if (new_row ->> 'id') is distinct from (old_row ->> 'id')
    or (new_row ->> 'owner_id') is distinct from (old_row ->> 'owner_id')
    or (new_row ->> 'created_at') is distinct from (old_row ->> 'created_at') then
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_identity_immutable';
  end if;

  if old_status is distinct from new_status then
    case tg_table_name
      when 'benchmark_studies' then
        transition_allowed :=
          (old_status = 'draft' and new_status = 'collecting')
          or (old_status = 'collecting' and new_status = 'analyzing')
          or (old_status = 'analyzing' and new_status in ('collecting', 'published'))
          or (old_status = 'published' and new_status = 'archived');
      when 'benchmark_study_subjects' then
        transition_allowed :=
          (old_status = 'invited' and new_status in ('active', 'withdrawn'))
          or (old_status = 'active' and new_status in ('completed', 'withdrawn'))
          or (old_status = 'completed' and new_status = 'withdrawn');
      when 'benchmark_observations' then
        transition_allowed := old_status = 'unverified' and new_status in ('verified', 'rejected');
      when 'benchmark_analysis_runs' then
        transition_allowed :=
          (old_status = 'queued' and new_status in ('running', 'failed'))
          or (old_status = 'running' and new_status in ('completed', 'failed'));
      when 'benchmark_aggregate_slices' then
        transition_allowed := old_status = 'draft' and new_status = 'published';
      when 'benchmark_reports' then
        transition_allowed :=
          (old_status = 'not_started' and new_status = 'running')
          or (old_status = 'running' and new_status in ('completed', 'failed'))
          or (old_status = 'failed' and new_status = 'running');
      when 'benchmark_publications' then
        transition_allowed :=
          (old_status = 'pending' and new_status = 'running')
          or (old_status = 'running' and new_status in ('published', 'failed'))
          or (old_status = 'failed' and new_status = 'running');
      else
        raise exception using errcode = '23514', message = 'benchmark_lifecycle_table_unsupported';
    end case;

    if not transition_allowed then
      raise exception using errcode = '23514', message = 'benchmark_lifecycle_transition_invalid';
    end if;
  end if;

  -- Final states are immutable, except that a failed report/publication may
  -- be retried through the explicit failed -> running transition above.
  if (tg_table_name = 'benchmark_studies' and old_status = 'archived')
    or (tg_table_name = 'benchmark_analysis_runs' and old_status in ('completed', 'failed'))
    or (tg_table_name = 'benchmark_aggregate_slices' and old_status = 'published')
    or (tg_table_name = 'benchmark_reports' and old_status = 'completed')
    or (tg_table_name = 'benchmark_publications' and old_status = 'published')
    or (tg_table_name = 'benchmark_observations' and old_status in ('verified', 'rejected'))
    or (tg_table_name = 'benchmark_study_subjects' and old_status = 'withdrawn') then
    if (new_row - array['updated_at']::text[]) is distinct from (old_row - array['updated_at']::text[]) then
      raise exception using errcode = '23514', message = 'benchmark_lifecycle_terminal_state_immutable';
    end if;
  end if;

  -- A run may start only while its study is explicitly in analysis.
  if tg_table_name = 'benchmark_analysis_runs' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_studies s
      where s.id = (new_row ->> 'study_id')::uuid
        and s.owner_id = (new_row ->> 'owner_id')::uuid
        and s.status = 'analyzing'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_run_study_not_analyzing';
    end if;
  elsif tg_table_name = 'benchmark_reports' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_report_run_not_completed';
    end if;
  elsif tg_table_name = 'benchmark_publications' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1
      from mio.benchmark_analysis_runs r
      join mio.benchmark_reports p
        on p.analysis_run_id = r.id
        and p.study_id = r.study_id
        and p.owner_id = r.owner_id
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
        and p.id = (new_row ->> 'report_id')::uuid
        and p.status = 'completed'
        and p.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_artifact_not_ready';
    end if;
  end if;

  -- Bind completion/publication to the exact successful upstream artefact.
  if tg_table_name = 'benchmark_analysis_runs' and new_status = 'completed'
    and old_status is distinct from new_status then
    if new_row ->> 'started_at' is null or new_row ->> 'completed_at' is null
      or (new_row ->> 'completed_at')::timestamptz < (new_row ->> 'started_at')::timestamptz
      or not exists (
        select 1 from mio.benchmark_studies s
        where s.id = (new_row ->> 'study_id')::uuid
          and s.owner_id = (new_row ->> 'owner_id')::uuid
          and s.status = 'analyzing'
      ) then
      raise exception using errcode = '23514', message = 'benchmark_analysis_completion_precondition_failed';
    end if;
  elsif tg_table_name = 'benchmark_aggregate_slices' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_aggregate_run_not_completed';
    end if;
  elsif tg_table_name = 'benchmark_reports' and new_status = 'completed'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_report_run_fingerprint_mismatch';
    end if;
  elsif tg_table_name = 'benchmark_publications' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1
      from mio.benchmark_analysis_runs r
      join mio.benchmark_reports p
        on p.analysis_run_id = r.id
        and p.study_id = r.study_id
        and p.owner_id = r.owner_id
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
        and p.id = (new_row ->> 'report_id')::uuid
        and p.status = 'completed'
        and p.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_artifact_precondition_failed';
    end if;

    if not exists (
      select 1 from mio.benchmark_aggregate_slices a
      where a.analysis_run_id = (new_row ->> 'analysis_run_id')::uuid
        and a.study_id = (new_row ->> 'study_id')::uuid
        and a.owner_id = (new_row ->> 'owner_id')::uuid
        and a.status = 'published'
    ) or exists (
      select 1
      from mio.benchmark_aggregate_slices a
      join mio.benchmark_studies s
        on s.id = a.study_id and s.owner_id = a.owner_id
      cross join lateral (
        select
          count(distinct ss.subject_id)::integer as actual_cohort,
          md5(coalesce(string_agg(distinct ss.subject_id::text, ',' order by ss.subject_id::text), '')) as actual_fingerprint
        from mio.benchmark_observations o
        join mio.benchmark_study_subjects ss
          on ss.id = o.study_subject_id
          and ss.study_id = o.study_id
          and ss.owner_id = o.owner_id
        join mio.benchmark_subjects subject
          on subject.id = ss.subject_id
          and subject.owner_id = ss.owner_id
        where o.owner_id = a.owner_id
          and o.study_id = a.study_id
          and o.metric_code = a.metric_code
          and o.catalog_version = a.catalog_version
          and o.metric_definition_version = a.metric_definition_version
          and o.period_start = a.period_start
          and o.period_end = a.period_end
          and o.dimension_key = a.dimension_key
          and o.verification_status = 'verified'
          and ss.participation_status in ('active', 'completed')
          and ss.participation_consent_status = 'accepted'
          and ss.consent_to_aggregate is true
          and (a.industry_code is null or subject.industry_code = a.industry_code)
          and (a.country_code is null or subject.country_code = a.country_code)
          and (a.size_band is null or subject.size_band = a.size_band)
          and (a.currency is null or subject.currency = a.currency)
      ) cohort
      where a.analysis_run_id = (new_row ->> 'analysis_run_id')::uuid
        and a.study_id = (new_row ->> 'study_id')::uuid
        and a.owner_id = (new_row ->> 'owner_id')::uuid
        and (
          a.status <> 'published'
          or a.cohort_size <> cohort.actual_cohort
          or a.cohort_fingerprint <> cohort.actual_fingerprint
          or cohort.actual_cohort < greatest(10, s.minimum_cohort_size)
        )
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_cohort_revalidation_failed';
    end if;
  elsif tg_table_name = 'benchmark_studies' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_publications p
      where p.study_id = (new_row ->> 'id')::uuid
        and p.owner_id = (new_row ->> 'owner_id')::uuid
        and p.status = 'published'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_study_publication_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_studies' and old_status = 'published' then
    if (new_row - array['status', 'updated_at']::text[])
      is distinct from (old_row - array['status', 'updated_at']::text[]) then
      raise exception using errcode = '23514', message = 'benchmark_published_study_immutable';
    end if;
  end if;

  -- Once a run is created its identity and input snapshot cannot drift.
  if tg_table_name = 'benchmark_analysis_runs'
    and ((new_row ->> 'run_id') is distinct from (old_row ->> 'run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')
      or (new_row ->> 'study_id') is distinct from (old_row ->> 'study_id')
      or (new_row -> 'methodology_versions') is distinct from (old_row -> 'methodology_versions')) then
    raise exception using errcode = '23514', message = 'benchmark_analysis_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_reports'
    and ((new_row ->> 'analysis_run_id') is distinct from (old_row ->> 'analysis_run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')) then
    raise exception using errcode = '23514', message = 'benchmark_report_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_publications'
    and ((new_row ->> 'analysis_run_id') is distinct from (old_row ->> 'analysis_run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')
      or (new_row ->> 'idempotency_key_hash') is distinct from (old_row ->> 'idempotency_key_hash')) then
    raise exception using errcode = '23514', message = 'benchmark_publication_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_aggregate_slices'
    and (new_row - array['status', 'published_at']::text[])
      is distinct from (old_row - array['status', 'published_at']::text[]) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_values_immutable';
  end if;

  return new;
end;
$mio$;

create trigger mio_benchmark_subjects_profile_snapshot_guard
  before update on mio.benchmark_subjects
  for each row execute function mio.prevent_benchmark_subject_profile_drift();
create trigger mio_benchmark_aggregate_slices_cohort_guard
  before insert or update on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_aggregate_cohort();

create trigger mio_benchmark_studies_initial_state
  before insert on mio.benchmark_studies
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_study_subjects_initial_state
  before insert on mio.benchmark_study_subjects
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_observations_initial_state
  before insert on mio.benchmark_observations
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_analysis_runs_initial_state
  before insert on mio.benchmark_analysis_runs
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_aggregate_slices_initial_state
  before insert on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_reports_initial_state
  before insert on mio.benchmark_reports
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_publications_initial_state
  before insert on mio.benchmark_publications
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();

create trigger mio_benchmark_studies_lifecycle
  before update on mio.benchmark_studies
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_study_subjects_lifecycle
  before update on mio.benchmark_study_subjects
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_observations_lifecycle
  before update on mio.benchmark_observations
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_analysis_runs_lifecycle
  before update on mio.benchmark_analysis_runs
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_aggregate_slices_lifecycle
  before update on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_reports_lifecycle
  before update on mio.benchmark_reports
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_publications_lifecycle
  before update on mio.benchmark_publications
  for each row execute function mio.enforce_benchmark_lifecycle_transition();

create trigger mio_benchmark_studies_set_updated_at
  before update on mio.benchmark_studies
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_subjects_set_updated_at
  before update on mio.benchmark_subjects
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_study_subjects_set_updated_at
  before update on mio.benchmark_study_subjects
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_observations_set_updated_at
  before update on mio.benchmark_observations
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_reports_set_updated_at
  before update on mio.benchmark_reports
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_publications_set_updated_at
  before update on mio.benchmark_publications
  for each row execute function mio.set_updated_at();

alter table mio.benchmark_studies enable row level security;
alter table mio.benchmark_subjects enable row level security;
alter table mio.benchmark_study_subjects enable row level security;
alter table mio.benchmark_observations enable row level security;
alter table mio.benchmark_analysis_runs enable row level security;
alter table mio.benchmark_aggregate_slices enable row level security;
alter table mio.benchmark_subject_scores enable row level security;
alter table mio.benchmark_reports enable row level security;
alter table mio.benchmark_publications enable row level security;

create policy mio_benchmark_studies_owner_select on mio.benchmark_studies
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_subjects_owner_select on mio.benchmark_subjects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_study_subjects_owner_select on mio.benchmark_study_subjects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_observations_owner_select on mio.benchmark_observations
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_analysis_runs_owner_select on mio.benchmark_analysis_runs
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_aggregate_slices_owner_select on mio.benchmark_aggregate_slices
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_subject_scores_owner_select on mio.benchmark_subject_scores
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_reports_owner_select on mio.benchmark_reports
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_publications_owner_select on mio.benchmark_publications
  for select to authenticated using (owner_id = (select auth.uid()));

-- The current mio schema default ACL grants authenticated arwd on new tables.
-- Explicitly remove direct writes until the owner-checked API/RPC paths exist.
revoke insert, update, delete on
  mio.benchmark_studies,
  mio.benchmark_subjects,
  mio.benchmark_study_subjects,
  mio.benchmark_observations,
  mio.benchmark_analysis_runs,
  mio.benchmark_aggregate_slices,
  mio.benchmark_subject_scores,
  mio.benchmark_reports,
  mio.benchmark_publications
from authenticated;

grant select on
  mio.benchmark_studies,
  mio.benchmark_subjects,
  mio.benchmark_study_subjects,
  mio.benchmark_observations,
  mio.benchmark_analysis_runs,
  mio.benchmark_aggregate_slices,
  mio.benchmark_subject_scores,
  mio.benchmark_reports,
  mio.benchmark_publications
to authenticated;

commit;

      )
    ),
  constraint mio_benchmark_reports_checksum_ck
    check (checksum is null or checksum ~ '^[0-9a-f]{64}
    check (
      status <> 'completed'
      or (
        storage_path is not null and char_length(btrim(storage_path)) > 0
        and checksum ~ '^[0-9a-f]{64}$'
      )
    )
);

create table mio.benchmark_publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  report_id uuid,
  input_fingerprint text not null check (input_fingerprint ~ '^[0-9a-f]{64}$'),
  idempotency_key_hash text not null check (idempotency_key_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending'
    check (status in ('pending', 'running', 'failed', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mio_benchmark_publications_key_uq unique (owner_id, study_id, idempotency_key_hash),
  constraint mio_benchmark_publications_study_owner_fk
    foreign key (study_id, owner_id) references mio.benchmark_studies(id, owner_id) on delete cascade,
  constraint mio_benchmark_publications_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_publications_report_fk
    foreign key (report_id, analysis_run_id, study_id, owner_id)
    references mio.benchmark_reports(id, analysis_run_id, study_id, owner_id) on delete restrict,
  constraint mio_benchmark_publications_status_ck
    check (
      (status = 'published' and published_at is not null and report_id is not null)
      or (status <> 'published' and published_at is null)
    )
);

create index mio_benchmark_studies_owner_project_status_idx
  on mio.benchmark_studies(owner_id, project_id, status, updated_at desc);
create index mio_benchmark_study_subjects_owner_study_status_idx
  on mio.benchmark_study_subjects(owner_id, study_id, participation_status);
create index mio_benchmark_observations_owner_study_metric_period_idx
  on mio.benchmark_observations(owner_id, study_id, metric_code, period_start, period_end);
create unique index mio_benchmark_observations_owner_request_uidx
  on mio.benchmark_observations(owner_id, request_id)
  where request_id is not null;
create index mio_benchmark_analysis_runs_owner_study_created_idx
  on mio.benchmark_analysis_runs(owner_id, study_id, created_at desc);
create index mio_benchmark_aggregate_slices_owner_study_run_status_idx
  on mio.benchmark_aggregate_slices(owner_id, study_id, analysis_run_id, status);
create index mio_benchmark_subject_scores_owner_study_run_idx
  on mio.benchmark_subject_scores(owner_id, study_id, analysis_run_id);
create index mio_benchmark_reports_owner_study_run_idx
  on mio.benchmark_reports(owner_id, study_id, analysis_run_id);
create index mio_benchmark_publications_owner_study_status_idx
  on mio.benchmark_publications(owner_id, study_id, status);


-- Recompute cohort_size from eligible source rows; never trust the submitted count.
create function mio.enforce_benchmark_aggregate_cohort()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  study_minimum integer;
  actual_cohort integer;
  actual_fingerprint text;
begin
  select s.minimum_cohort_size into study_minimum
  from mio.benchmark_studies s
  where s.id = new.study_id and s.owner_id = new.owner_id
  for update;

  if not found then
    raise exception using errcode = '23503', message = 'benchmark_cohort_study_missing';
  end if;

  select
    count(distinct ss.subject_id)::integer,
    md5(coalesce(string_agg(distinct ss.subject_id::text, ',' order by ss.subject_id::text), ''))
    into actual_cohort, actual_fingerprint
  from mio.benchmark_observations o
  join mio.benchmark_study_subjects ss
    on ss.id = o.study_subject_id
    and ss.study_id = o.study_id
    and ss.owner_id = o.owner_id
  join mio.benchmark_subjects subject
    on subject.id = ss.subject_id
    and subject.owner_id = ss.owner_id
  where o.owner_id = new.owner_id
    and o.study_id = new.study_id
    and o.metric_code = new.metric_code
    and o.catalog_version = new.catalog_version
    and o.metric_definition_version = new.metric_definition_version
    and o.period_start = new.period_start
    and o.period_end = new.period_end
    and o.dimension_key = new.dimension_key
    and o.verification_status = 'verified'
    and ss.participation_status in ('active', 'completed')
    and ss.participation_consent_status = 'accepted'
    and ss.consent_to_aggregate is true
    and (new.industry_code is null or subject.industry_code = new.industry_code)
    and (new.country_code is null or subject.country_code = new.country_code)
    and (new.size_band is null or subject.size_band = new.size_band)
    and (new.currency is null or subject.currency = new.currency);

  if actual_cohort < greatest(10, study_minimum) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_cohort_below_privacy_threshold';
  end if;

  if tg_op = 'INSERT' then
    new.cohort_size := actual_cohort;
    new.cohort_fingerprint := actual_fingerprint;
  elsif old.cohort_size is distinct from actual_cohort
    or old.cohort_fingerprint is distinct from actual_fingerprint then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_cohort_changed_reanalysis_required';
  end if;

  return new;
end;
$mio$;

-- Freeze comparison dimensions after a subject has joined a study.
create function mio.prevent_benchmark_subject_profile_drift()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
begin
  if exists (
    select 1 from mio.benchmark_study_subjects ss
    where ss.subject_id = old.id and ss.owner_id = old.owner_id
  ) then
    raise exception using errcode = '23514', message = 'benchmark_subject_profile_linked_immutable';
  end if;
  return new;
end;
$mio$;

-- New lifecycle rows must begin in their single permitted initial state.
create function mio.enforce_benchmark_lifecycle_initial_state()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  row_data jsonb := to_jsonb(new);
  initial_status text;
  expected_status text;
  study_status text;
begin
  if tg_table_name <> 'benchmark_studies' and tg_table_name <> 'benchmark_subjects' then
    select s.status into study_status
    from mio.benchmark_studies s
    where s.id = (row_data ->> 'study_id')::uuid
      and s.owner_id = (row_data ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_lifecycle_study_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_study_subjects'
    and study_status not in ('draft', 'collecting') then
    raise exception using errcode = '23514', message = 'benchmark_participant_study_not_open';
  elsif tg_table_name = 'benchmark_observations' then
    if study_status <> 'collecting' or not exists (
      select 1 from mio.benchmark_study_subjects ss
      where ss.id = (row_data ->> 'study_subject_id')::uuid
        and ss.study_id = (row_data ->> 'study_id')::uuid
        and ss.owner_id = (row_data ->> 'owner_id')::uuid
        and ss.participation_status in ('active', 'completed')
        and ss.participation_consent_status = 'accepted'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_observation_participant_not_active_or_consented';
    end if;
  elsif tg_table_name = 'benchmark_analysis_runs' and study_status <> 'analyzing' then
    raise exception using errcode = '23514', message = 'benchmark_run_study_not_analyzing';
  elsif tg_table_name = 'benchmark_aggregate_slices' and not exists (
    select 1 from mio.benchmark_analysis_runs r
    where r.id = (row_data ->> 'analysis_run_id')::uuid
      and r.study_id = (row_data ->> 'study_id')::uuid
      and r.owner_id = (row_data ->> 'owner_id')::uuid
      and r.status = 'completed'
  ) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_run_not_completed';
  elsif tg_table_name = 'benchmark_reports' and not exists (
    select 1 from mio.benchmark_analysis_runs r
    where r.id = (row_data ->> 'analysis_run_id')::uuid
      and r.study_id = (row_data ->> 'study_id')::uuid
      and r.owner_id = (row_data ->> 'owner_id')::uuid
      and r.status = 'completed'
      and r.input_fingerprint = row_data ->> 'input_fingerprint'
  ) then
    raise exception using errcode = '23514', message = 'benchmark_report_run_not_completed';
  elsif tg_table_name = 'benchmark_publications' and study_status <> 'analyzing' then
    raise exception using errcode = '23514', message = 'benchmark_publication_study_not_analyzing';
  end if;

  if tg_table_name = 'benchmark_study_subjects' then
    perform 1 from mio.benchmark_subjects subject
    where subject.id = (row_data ->> 'subject_id')::uuid
      and subject.owner_id = (row_data ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_subject_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_studies' then
    initial_status := row_data ->> 'status';
    expected_status := 'draft';
  elsif tg_table_name = 'benchmark_study_subjects' then
    initial_status := row_data ->> 'participation_status';
    expected_status := 'invited';
  elsif tg_table_name = 'benchmark_observations' then
    initial_status := row_data ->> 'verification_status';
    expected_status := 'unverified';
  elsif tg_table_name = 'benchmark_analysis_runs' then
    initial_status := row_data ->> 'status';
    expected_status := 'queued';
  elsif tg_table_name = 'benchmark_aggregate_slices' then
    initial_status := row_data ->> 'status';
    expected_status := 'draft';
  elsif tg_table_name = 'benchmark_reports' then
    initial_status := row_data ->> 'status';
    expected_status := 'not_started';
  elsif tg_table_name = 'benchmark_publications' then
    initial_status := row_data ->> 'status';
    expected_status := 'pending';
  else
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_insert_table_unsupported';
  end if;

  if initial_status is distinct from expected_status then
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_initial_state_invalid';
  end if;
  return new;
end;
$mio$;

-- Enforce lifecycle transitions at the database boundary. This is an invoker
-- trigger: it adds no privilege escalation and does not grant table writes.
create function mio.enforce_benchmark_lifecycle_transition()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  old_row jsonb := to_jsonb(old);
  new_row jsonb := to_jsonb(new);
  old_status text := old_row ->> 'status';
  new_status text := new_row ->> 'status';
  transition_allowed boolean := false;
begin
  if tg_table_name <> 'benchmark_studies' then
    perform 1 from mio.benchmark_studies s
    where s.id = (new_row ->> 'study_id')::uuid
      and s.owner_id = (new_row ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_lifecycle_study_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_study_subjects' then
    old_status := old_row ->> 'participation_status';
    new_status := new_row ->> 'participation_status';
  elsif tg_table_name = 'benchmark_observations' then
    old_status := old_row ->> 'verification_status';
    new_status := new_row ->> 'verification_status';
  end if;

  if (new_row ->> 'id') is distinct from (old_row ->> 'id')
    or (new_row ->> 'owner_id') is distinct from (old_row ->> 'owner_id')
    or (new_row ->> 'created_at') is distinct from (old_row ->> 'created_at') then
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_identity_immutable';
  end if;

  if old_status is distinct from new_status then
    case tg_table_name
      when 'benchmark_studies' then
        transition_allowed :=
          (old_status = 'draft' and new_status = 'collecting')
          or (old_status = 'collecting' and new_status = 'analyzing')
          or (old_status = 'analyzing' and new_status in ('collecting', 'published'))
          or (old_status = 'published' and new_status = 'archived');
      when 'benchmark_study_subjects' then
        transition_allowed :=
          (old_status = 'invited' and new_status in ('active', 'withdrawn'))
          or (old_status = 'active' and new_status in ('completed', 'withdrawn'))
          or (old_status = 'completed' and new_status = 'withdrawn');
      when 'benchmark_observations' then
        transition_allowed := old_status = 'unverified' and new_status in ('verified', 'rejected');
      when 'benchmark_analysis_runs' then
        transition_allowed :=
          (old_status = 'queued' and new_status in ('running', 'failed'))
          or (old_status = 'running' and new_status in ('completed', 'failed'));
      when 'benchmark_aggregate_slices' then
        transition_allowed := old_status = 'draft' and new_status = 'published';
      when 'benchmark_reports' then
        transition_allowed :=
          (old_status = 'not_started' and new_status = 'running')
          or (old_status = 'running' and new_status in ('completed', 'failed'))
          or (old_status = 'failed' and new_status = 'running');
      when 'benchmark_publications' then
        transition_allowed :=
          (old_status = 'pending' and new_status = 'running')
          or (old_status = 'running' and new_status in ('published', 'failed'))
          or (old_status = 'failed' and new_status = 'running');
      else
        raise exception using errcode = '23514', message = 'benchmark_lifecycle_table_unsupported';
    end case;

    if not transition_allowed then
      raise exception using errcode = '23514', message = 'benchmark_lifecycle_transition_invalid';
    end if;
  end if;

  -- Final states are immutable, except that a failed report/publication may
  -- be retried through the explicit failed -> running transition above.
  if (tg_table_name = 'benchmark_studies' and old_status = 'archived')
    or (tg_table_name = 'benchmark_analysis_runs' and old_status in ('completed', 'failed'))
    or (tg_table_name = 'benchmark_aggregate_slices' and old_status = 'published')
    or (tg_table_name = 'benchmark_reports' and old_status = 'completed')
    or (tg_table_name = 'benchmark_publications' and old_status = 'published')
    or (tg_table_name = 'benchmark_observations' and old_status in ('verified', 'rejected'))
    or (tg_table_name = 'benchmark_study_subjects' and old_status = 'withdrawn') then
    if (new_row - array['updated_at']::text[]) is distinct from (old_row - array['updated_at']::text[]) then
      raise exception using errcode = '23514', message = 'benchmark_lifecycle_terminal_state_immutable';
    end if;
  end if;

  -- A run may start only while its study is explicitly in analysis.
  if tg_table_name = 'benchmark_analysis_runs' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_studies s
      where s.id = (new_row ->> 'study_id')::uuid
        and s.owner_id = (new_row ->> 'owner_id')::uuid
        and s.status = 'analyzing'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_run_study_not_analyzing';
    end if;
  elsif tg_table_name = 'benchmark_reports' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_report_run_not_completed';
    end if;
  elsif tg_table_name = 'benchmark_publications' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1
      from mio.benchmark_analysis_runs r
      join mio.benchmark_reports p
        on p.analysis_run_id = r.id
        and p.study_id = r.study_id
        and p.owner_id = r.owner_id
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
        and p.id = (new_row ->> 'report_id')::uuid
        and p.status = 'completed'
        and p.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_artifact_not_ready';
    end if;
  end if;

  -- Bind completion/publication to the exact successful upstream artefact.
  if tg_table_name = 'benchmark_analysis_runs' and new_status = 'completed'
    and old_status is distinct from new_status then
    if new_row ->> 'started_at' is null or new_row ->> 'completed_at' is null
      or (new_row ->> 'completed_at')::timestamptz < (new_row ->> 'started_at')::timestamptz
      or not exists (
        select 1 from mio.benchmark_studies s
        where s.id = (new_row ->> 'study_id')::uuid
          and s.owner_id = (new_row ->> 'owner_id')::uuid
          and s.status = 'analyzing'
      ) then
      raise exception using errcode = '23514', message = 'benchmark_analysis_completion_precondition_failed';
    end if;
  elsif tg_table_name = 'benchmark_aggregate_slices' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_aggregate_run_not_completed';
    end if;
  elsif tg_table_name = 'benchmark_reports' and new_status = 'completed'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_report_run_fingerprint_mismatch';
    end if;
  elsif tg_table_name = 'benchmark_publications' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1
      from mio.benchmark_analysis_runs r
      join mio.benchmark_reports p
        on p.analysis_run_id = r.id
        and p.study_id = r.study_id
        and p.owner_id = r.owner_id
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
        and p.id = (new_row ->> 'report_id')::uuid
        and p.status = 'completed'
        and p.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_artifact_precondition_failed';
    end if;

    if not exists (
      select 1 from mio.benchmark_aggregate_slices a
      where a.analysis_run_id = (new_row ->> 'analysis_run_id')::uuid
        and a.study_id = (new_row ->> 'study_id')::uuid
        and a.owner_id = (new_row ->> 'owner_id')::uuid
        and a.status = 'published'
    ) or exists (
      select 1
      from mio.benchmark_aggregate_slices a
      join mio.benchmark_studies s
        on s.id = a.study_id and s.owner_id = a.owner_id
      cross join lateral (
        select
          count(distinct ss.subject_id)::integer as actual_cohort,
          md5(coalesce(string_agg(distinct ss.subject_id::text, ',' order by ss.subject_id::text), '')) as actual_fingerprint
        from mio.benchmark_observations o
        join mio.benchmark_study_subjects ss
          on ss.id = o.study_subject_id
          and ss.study_id = o.study_id
          and ss.owner_id = o.owner_id
        join mio.benchmark_subjects subject
          on subject.id = ss.subject_id
          and subject.owner_id = ss.owner_id
        where o.owner_id = a.owner_id
          and o.study_id = a.study_id
          and o.metric_code = a.metric_code
          and o.catalog_version = a.catalog_version
          and o.metric_definition_version = a.metric_definition_version
          and o.period_start = a.period_start
          and o.period_end = a.period_end
          and o.dimension_key = a.dimension_key
          and o.verification_status = 'verified'
          and ss.participation_status in ('active', 'completed')
          and ss.participation_consent_status = 'accepted'
          and ss.consent_to_aggregate is true
          and (a.industry_code is null or subject.industry_code = a.industry_code)
          and (a.country_code is null or subject.country_code = a.country_code)
          and (a.size_band is null or subject.size_band = a.size_band)
          and (a.currency is null or subject.currency = a.currency)
      ) cohort
      where a.analysis_run_id = (new_row ->> 'analysis_run_id')::uuid
        and a.study_id = (new_row ->> 'study_id')::uuid
        and a.owner_id = (new_row ->> 'owner_id')::uuid
        and (
          a.status <> 'published'
          or a.cohort_size <> cohort.actual_cohort
          or a.cohort_fingerprint <> cohort.actual_fingerprint
          or cohort.actual_cohort < greatest(10, s.minimum_cohort_size)
        )
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_cohort_revalidation_failed';
    end if;
  elsif tg_table_name = 'benchmark_studies' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_publications p
      where p.study_id = (new_row ->> 'id')::uuid
        and p.owner_id = (new_row ->> 'owner_id')::uuid
        and p.status = 'published'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_study_publication_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_studies' and old_status = 'published' then
    if (new_row - array['status', 'updated_at']::text[])
      is distinct from (old_row - array['status', 'updated_at']::text[]) then
      raise exception using errcode = '23514', message = 'benchmark_published_study_immutable';
    end if;
  end if;

  -- Once a run is created its identity and input snapshot cannot drift.
  if tg_table_name = 'benchmark_analysis_runs'
    and ((new_row ->> 'run_id') is distinct from (old_row ->> 'run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')
      or (new_row ->> 'study_id') is distinct from (old_row ->> 'study_id')
      or (new_row -> 'methodology_versions') is distinct from (old_row -> 'methodology_versions')) then
    raise exception using errcode = '23514', message = 'benchmark_analysis_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_reports'
    and ((new_row ->> 'analysis_run_id') is distinct from (old_row ->> 'analysis_run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')) then
    raise exception using errcode = '23514', message = 'benchmark_report_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_publications'
    and ((new_row ->> 'analysis_run_id') is distinct from (old_row ->> 'analysis_run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')
      or (new_row ->> 'idempotency_key_hash') is distinct from (old_row ->> 'idempotency_key_hash')) then
    raise exception using errcode = '23514', message = 'benchmark_publication_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_aggregate_slices'
    and (new_row - array['status', 'published_at']::text[])
      is distinct from (old_row - array['status', 'published_at']::text[]) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_values_immutable';
  end if;

  return new;
end;
$mio$;

create trigger mio_benchmark_subjects_profile_snapshot_guard
  before update on mio.benchmark_subjects
  for each row execute function mio.prevent_benchmark_subject_profile_drift();
create trigger mio_benchmark_aggregate_slices_cohort_guard
  before insert or update on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_aggregate_cohort();

create trigger mio_benchmark_studies_initial_state
  before insert on mio.benchmark_studies
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_study_subjects_initial_state
  before insert on mio.benchmark_study_subjects
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_observations_initial_state
  before insert on mio.benchmark_observations
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_analysis_runs_initial_state
  before insert on mio.benchmark_analysis_runs
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_aggregate_slices_initial_state
  before insert on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_reports_initial_state
  before insert on mio.benchmark_reports
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_publications_initial_state
  before insert on mio.benchmark_publications
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();

create trigger mio_benchmark_studies_lifecycle
  before update on mio.benchmark_studies
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_study_subjects_lifecycle
  before update on mio.benchmark_study_subjects
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_observations_lifecycle
  before update on mio.benchmark_observations
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_analysis_runs_lifecycle
  before update on mio.benchmark_analysis_runs
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_aggregate_slices_lifecycle
  before update on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_reports_lifecycle
  before update on mio.benchmark_reports
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_publications_lifecycle
  before update on mio.benchmark_publications
  for each row execute function mio.enforce_benchmark_lifecycle_transition();

create trigger mio_benchmark_studies_set_updated_at
  before update on mio.benchmark_studies
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_subjects_set_updated_at
  before update on mio.benchmark_subjects
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_study_subjects_set_updated_at
  before update on mio.benchmark_study_subjects
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_observations_set_updated_at
  before update on mio.benchmark_observations
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_reports_set_updated_at
  before update on mio.benchmark_reports
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_publications_set_updated_at
  before update on mio.benchmark_publications
  for each row execute function mio.set_updated_at();

alter table mio.benchmark_studies enable row level security;
alter table mio.benchmark_subjects enable row level security;
alter table mio.benchmark_study_subjects enable row level security;
alter table mio.benchmark_observations enable row level security;
alter table mio.benchmark_analysis_runs enable row level security;
alter table mio.benchmark_aggregate_slices enable row level security;
alter table mio.benchmark_subject_scores enable row level security;
alter table mio.benchmark_reports enable row level security;
alter table mio.benchmark_publications enable row level security;

create policy mio_benchmark_studies_owner_select on mio.benchmark_studies
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_subjects_owner_select on mio.benchmark_subjects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_study_subjects_owner_select on mio.benchmark_study_subjects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_observations_owner_select on mio.benchmark_observations
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_analysis_runs_owner_select on mio.benchmark_analysis_runs
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_aggregate_slices_owner_select on mio.benchmark_aggregate_slices
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_subject_scores_owner_select on mio.benchmark_subject_scores
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_reports_owner_select on mio.benchmark_reports
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_publications_owner_select on mio.benchmark_publications
  for select to authenticated using (owner_id = (select auth.uid()));

-- The current mio schema default ACL grants authenticated arwd on new tables.
-- Explicitly remove direct writes until the owner-checked API/RPC paths exist.
revoke insert, update, delete on
  mio.benchmark_studies,
  mio.benchmark_subjects,
  mio.benchmark_study_subjects,
  mio.benchmark_observations,
  mio.benchmark_analysis_runs,
  mio.benchmark_aggregate_slices,
  mio.benchmark_subject_scores,
  mio.benchmark_reports,
  mio.benchmark_publications
from authenticated;

grant select on
  mio.benchmark_studies,
  mio.benchmark_subjects,
  mio.benchmark_study_subjects,
  mio.benchmark_observations,
  mio.benchmark_analysis_runs,
  mio.benchmark_aggregate_slices,
  mio.benchmark_subject_scores,
  mio.benchmark_reports,
  mio.benchmark_publications
to authenticated;

commit;
),
  constraint mio_benchmark_reports_failed_cleanup_ck
    check (
      status not in ('not_started', 'failed')
      or (storage_path is null and checksum is null)
    ),
  constraint mio_benchmark_reports_completed_ck
    check (
      status <> 'completed'
      or (
        storage_path is not null and char_length(btrim(storage_path)) > 0
        and checksum ~ '^[0-9a-f]{64}$'
      )
    )
);

create table mio.benchmark_publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  report_id uuid,
  input_fingerprint text not null check (input_fingerprint ~ '^[0-9a-f]{64}$'),
  idempotency_key_hash text not null check (idempotency_key_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending'
    check (status in ('pending', 'running', 'failed', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mio_benchmark_publications_key_uq unique (owner_id, study_id, idempotency_key_hash),
  constraint mio_benchmark_publications_study_owner_fk
    foreign key (study_id, owner_id) references mio.benchmark_studies(id, owner_id) on delete cascade,
  constraint mio_benchmark_publications_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_publications_report_fk
    foreign key (report_id, analysis_run_id, study_id, owner_id)
    references mio.benchmark_reports(id, analysis_run_id, study_id, owner_id) on delete restrict,
  constraint mio_benchmark_publications_status_ck
    check (
      (status = 'published' and published_at is not null and report_id is not null)
      or (status <> 'published' and published_at is null)
    )
);

create index mio_benchmark_studies_owner_project_status_idx
  on mio.benchmark_studies(owner_id, project_id, status, updated_at desc);
create index mio_benchmark_study_subjects_owner_study_status_idx
  on mio.benchmark_study_subjects(owner_id, study_id, participation_status);
create index mio_benchmark_observations_owner_study_metric_period_idx
  on mio.benchmark_observations(owner_id, study_id, metric_code, period_start, period_end);
create unique index mio_benchmark_observations_owner_request_uidx
  on mio.benchmark_observations(owner_id, request_id)
  where request_id is not null;
create index mio_benchmark_analysis_runs_owner_study_created_idx
  on mio.benchmark_analysis_runs(owner_id, study_id, created_at desc);
create index mio_benchmark_aggregate_slices_owner_study_run_status_idx
  on mio.benchmark_aggregate_slices(owner_id, study_id, analysis_run_id, status);
create index mio_benchmark_subject_scores_owner_study_run_idx
  on mio.benchmark_subject_scores(owner_id, study_id, analysis_run_id);
create index mio_benchmark_reports_owner_study_run_idx
  on mio.benchmark_reports(owner_id, study_id, analysis_run_id);
create index mio_benchmark_publications_owner_study_status_idx
  on mio.benchmark_publications(owner_id, study_id, status);


-- Recompute cohort_size from eligible source rows; never trust the submitted count.
create function mio.enforce_benchmark_aggregate_cohort()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  study_minimum integer;
  actual_cohort integer;
  actual_fingerprint text;
begin
  select s.minimum_cohort_size into study_minimum
  from mio.benchmark_studies s
  where s.id = new.study_id and s.owner_id = new.owner_id
  for update;

  if not found then
    raise exception using errcode = '23503', message = 'benchmark_cohort_study_missing';
  end if;

  select
    count(distinct ss.subject_id)::integer,
    md5(coalesce(string_agg(distinct ss.subject_id::text, ',' order by ss.subject_id::text), ''))
    into actual_cohort, actual_fingerprint
  from mio.benchmark_observations o
  join mio.benchmark_study_subjects ss
    on ss.id = o.study_subject_id
    and ss.study_id = o.study_id
    and ss.owner_id = o.owner_id
  join mio.benchmark_subjects subject
    on subject.id = ss.subject_id
    and subject.owner_id = ss.owner_id
  where o.owner_id = new.owner_id
    and o.study_id = new.study_id
    and o.metric_code = new.metric_code
    and o.catalog_version = new.catalog_version
    and o.metric_definition_version = new.metric_definition_version
    and o.period_start = new.period_start
    and o.period_end = new.period_end
    and o.dimension_key = new.dimension_key
    and o.verification_status = 'verified'
    and ss.participation_status in ('active', 'completed')
    and ss.participation_consent_status = 'accepted'
    and ss.consent_to_aggregate is true
    and (new.industry_code is null or subject.industry_code = new.industry_code)
    and (new.country_code is null or subject.country_code = new.country_code)
    and (new.size_band is null or subject.size_band = new.size_band)
    and (new.currency is null or subject.currency = new.currency);

  if actual_cohort < greatest(10, study_minimum) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_cohort_below_privacy_threshold';
  end if;

  if tg_op = 'INSERT' then
    new.cohort_size := actual_cohort;
    new.cohort_fingerprint := actual_fingerprint;
  elsif old.cohort_size is distinct from actual_cohort
    or old.cohort_fingerprint is distinct from actual_fingerprint then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_cohort_changed_reanalysis_required';
  end if;

  return new;
end;
$mio$;

-- Freeze comparison dimensions after a subject has joined a study.
create function mio.prevent_benchmark_subject_profile_drift()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
begin
  if exists (
    select 1 from mio.benchmark_study_subjects ss
    where ss.subject_id = old.id and ss.owner_id = old.owner_id
  ) then
    raise exception using errcode = '23514', message = 'benchmark_subject_profile_linked_immutable';
  end if;
  return new;
end;
$mio$;

-- New lifecycle rows must begin in their single permitted initial state.
create function mio.enforce_benchmark_lifecycle_initial_state()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  row_data jsonb := to_jsonb(new);
  initial_status text;
  expected_status text;
  study_status text;
begin
  if tg_table_name <> 'benchmark_studies' and tg_table_name <> 'benchmark_subjects' then
    select s.status into study_status
    from mio.benchmark_studies s
    where s.id = (row_data ->> 'study_id')::uuid
      and s.owner_id = (row_data ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_lifecycle_study_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_study_subjects'
    and study_status not in ('draft', 'collecting') then
    raise exception using errcode = '23514', message = 'benchmark_participant_study_not_open';
  elsif tg_table_name = 'benchmark_observations' then
    if study_status <> 'collecting' or not exists (
      select 1 from mio.benchmark_study_subjects ss
      where ss.id = (row_data ->> 'study_subject_id')::uuid
        and ss.study_id = (row_data ->> 'study_id')::uuid
        and ss.owner_id = (row_data ->> 'owner_id')::uuid
        and ss.participation_status in ('active', 'completed')
        and ss.participation_consent_status = 'accepted'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_observation_participant_not_active_or_consented';
    end if;
  elsif tg_table_name = 'benchmark_analysis_runs' and study_status <> 'analyzing' then
    raise exception using errcode = '23514', message = 'benchmark_run_study_not_analyzing';
  elsif tg_table_name = 'benchmark_aggregate_slices' and not exists (
    select 1 from mio.benchmark_analysis_runs r
    where r.id = (row_data ->> 'analysis_run_id')::uuid
      and r.study_id = (row_data ->> 'study_id')::uuid
      and r.owner_id = (row_data ->> 'owner_id')::uuid
      and r.status = 'completed'
  ) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_run_not_completed';
  elsif tg_table_name = 'benchmark_reports' and not exists (
    select 1 from mio.benchmark_analysis_runs r
    where r.id = (row_data ->> 'analysis_run_id')::uuid
      and r.study_id = (row_data ->> 'study_id')::uuid
      and r.owner_id = (row_data ->> 'owner_id')::uuid
      and r.status = 'completed'
      and r.input_fingerprint = row_data ->> 'input_fingerprint'
  ) then
    raise exception using errcode = '23514', message = 'benchmark_report_run_not_completed';
  elsif tg_table_name = 'benchmark_publications' and study_status <> 'analyzing' then
    raise exception using errcode = '23514', message = 'benchmark_publication_study_not_analyzing';
  end if;

  if tg_table_name = 'benchmark_study_subjects' then
    perform 1 from mio.benchmark_subjects subject
    where subject.id = (row_data ->> 'subject_id')::uuid
      and subject.owner_id = (row_data ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_subject_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_studies' then
    initial_status := row_data ->> 'status';
    expected_status := 'draft';
  elsif tg_table_name = 'benchmark_study_subjects' then
    initial_status := row_data ->> 'participation_status';
    expected_status := 'invited';
  elsif tg_table_name = 'benchmark_observations' then
    initial_status := row_data ->> 'verification_status';
    expected_status := 'unverified';
  elsif tg_table_name = 'benchmark_analysis_runs' then
    initial_status := row_data ->> 'status';
    expected_status := 'queued';
  elsif tg_table_name = 'benchmark_aggregate_slices' then
    initial_status := row_data ->> 'status';
    expected_status := 'draft';
  elsif tg_table_name = 'benchmark_reports' then
    initial_status := row_data ->> 'status';
    expected_status := 'not_started';
  elsif tg_table_name = 'benchmark_publications' then
    initial_status := row_data ->> 'status';
    expected_status := 'pending';
  else
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_insert_table_unsupported';
  end if;

  if initial_status is distinct from expected_status then
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_initial_state_invalid';
  end if;
  return new;
end;
$mio$;

-- Enforce lifecycle transitions at the database boundary. This is an invoker
-- trigger: it adds no privilege escalation and does not grant table writes.
create function mio.enforce_benchmark_lifecycle_transition()
returns trigger
language plpgsql
set search_path = pg_catalog, mio
as $mio$
declare
  old_row jsonb := to_jsonb(old);
  new_row jsonb := to_jsonb(new);
  old_status text := old_row ->> 'status';
  new_status text := new_row ->> 'status';
  transition_allowed boolean := false;
begin
  if tg_table_name <> 'benchmark_studies' then
    perform 1 from mio.benchmark_studies s
    where s.id = (new_row ->> 'study_id')::uuid
      and s.owner_id = (new_row ->> 'owner_id')::uuid
    for update;
    if not found then
      raise exception using errcode = '23503', message = 'benchmark_lifecycle_study_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_study_subjects' then
    old_status := old_row ->> 'participation_status';
    new_status := new_row ->> 'participation_status';
  elsif tg_table_name = 'benchmark_observations' then
    old_status := old_row ->> 'verification_status';
    new_status := new_row ->> 'verification_status';
  end if;

  if (new_row ->> 'id') is distinct from (old_row ->> 'id')
    or (new_row ->> 'owner_id') is distinct from (old_row ->> 'owner_id')
    or (new_row ->> 'created_at') is distinct from (old_row ->> 'created_at') then
    raise exception using errcode = '23514', message = 'benchmark_lifecycle_identity_immutable';
  end if;

  if old_status is distinct from new_status then
    case tg_table_name
      when 'benchmark_studies' then
        transition_allowed :=
          (old_status = 'draft' and new_status = 'collecting')
          or (old_status = 'collecting' and new_status = 'analyzing')
          or (old_status = 'analyzing' and new_status in ('collecting', 'published'))
          or (old_status = 'published' and new_status = 'archived');
      when 'benchmark_study_subjects' then
        transition_allowed :=
          (old_status = 'invited' and new_status in ('active', 'withdrawn'))
          or (old_status = 'active' and new_status in ('completed', 'withdrawn'))
          or (old_status = 'completed' and new_status = 'withdrawn');
      when 'benchmark_observations' then
        transition_allowed := old_status = 'unverified' and new_status in ('verified', 'rejected');
      when 'benchmark_analysis_runs' then
        transition_allowed :=
          (old_status = 'queued' and new_status in ('running', 'failed'))
          or (old_status = 'running' and new_status in ('completed', 'failed'));
      when 'benchmark_aggregate_slices' then
        transition_allowed := old_status = 'draft' and new_status = 'published';
      when 'benchmark_reports' then
        transition_allowed :=
          (old_status = 'not_started' and new_status = 'running')
          or (old_status = 'running' and new_status in ('completed', 'failed'))
          or (old_status = 'failed' and new_status = 'running');
      when 'benchmark_publications' then
        transition_allowed :=
          (old_status = 'pending' and new_status = 'running')
          or (old_status = 'running' and new_status in ('published', 'failed'))
          or (old_status = 'failed' and new_status = 'running');
      else
        raise exception using errcode = '23514', message = 'benchmark_lifecycle_table_unsupported';
    end case;

    if not transition_allowed then
      raise exception using errcode = '23514', message = 'benchmark_lifecycle_transition_invalid';
    end if;
  end if;

  -- Final states are immutable, except that a failed report/publication may
  -- be retried through the explicit failed -> running transition above.
  if (tg_table_name = 'benchmark_studies' and old_status = 'archived')
    or (tg_table_name = 'benchmark_analysis_runs' and old_status in ('completed', 'failed'))
    or (tg_table_name = 'benchmark_aggregate_slices' and old_status = 'published')
    or (tg_table_name = 'benchmark_reports' and old_status = 'completed')
    or (tg_table_name = 'benchmark_publications' and old_status = 'published')
    or (tg_table_name = 'benchmark_observations' and old_status in ('verified', 'rejected'))
    or (tg_table_name = 'benchmark_study_subjects' and old_status = 'withdrawn') then
    if (new_row - array['updated_at']::text[]) is distinct from (old_row - array['updated_at']::text[]) then
      raise exception using errcode = '23514', message = 'benchmark_lifecycle_terminal_state_immutable';
    end if;
  end if;

  -- A run may start only while its study is explicitly in analysis.
  if tg_table_name = 'benchmark_analysis_runs' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_studies s
      where s.id = (new_row ->> 'study_id')::uuid
        and s.owner_id = (new_row ->> 'owner_id')::uuid
        and s.status = 'analyzing'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_run_study_not_analyzing';
    end if;
  elsif tg_table_name = 'benchmark_reports' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_report_run_not_completed';
    end if;
  elsif tg_table_name = 'benchmark_publications' and new_status = 'running'
    and old_status is distinct from new_status then
    if not exists (
      select 1
      from mio.benchmark_analysis_runs r
      join mio.benchmark_reports p
        on p.analysis_run_id = r.id
        and p.study_id = r.study_id
        and p.owner_id = r.owner_id
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
        and p.id = (new_row ->> 'report_id')::uuid
        and p.status = 'completed'
        and p.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_artifact_not_ready';
    end if;
  end if;

  -- Bind completion/publication to the exact successful upstream artefact.
  if tg_table_name = 'benchmark_analysis_runs' and new_status = 'completed'
    and old_status is distinct from new_status then
    if new_row ->> 'started_at' is null or new_row ->> 'completed_at' is null
      or (new_row ->> 'completed_at')::timestamptz < (new_row ->> 'started_at')::timestamptz
      or not exists (
        select 1 from mio.benchmark_studies s
        where s.id = (new_row ->> 'study_id')::uuid
          and s.owner_id = (new_row ->> 'owner_id')::uuid
          and s.status = 'analyzing'
      ) then
      raise exception using errcode = '23514', message = 'benchmark_analysis_completion_precondition_failed';
    end if;
  elsif tg_table_name = 'benchmark_aggregate_slices' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_aggregate_run_not_completed';
    end if;
  elsif tg_table_name = 'benchmark_reports' and new_status = 'completed'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_analysis_runs r
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_report_run_fingerprint_mismatch';
    end if;
  elsif tg_table_name = 'benchmark_publications' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1
      from mio.benchmark_analysis_runs r
      join mio.benchmark_reports p
        on p.analysis_run_id = r.id
        and p.study_id = r.study_id
        and p.owner_id = r.owner_id
      where r.id = (new_row ->> 'analysis_run_id')::uuid
        and r.study_id = (new_row ->> 'study_id')::uuid
        and r.owner_id = (new_row ->> 'owner_id')::uuid
        and r.status = 'completed'
        and r.input_fingerprint = new_row ->> 'input_fingerprint'
        and p.id = (new_row ->> 'report_id')::uuid
        and p.status = 'completed'
        and p.input_fingerprint = new_row ->> 'input_fingerprint'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_artifact_precondition_failed';
    end if;

    if not exists (
      select 1 from mio.benchmark_aggregate_slices a
      where a.analysis_run_id = (new_row ->> 'analysis_run_id')::uuid
        and a.study_id = (new_row ->> 'study_id')::uuid
        and a.owner_id = (new_row ->> 'owner_id')::uuid
        and a.status = 'published'
    ) or exists (
      select 1
      from mio.benchmark_aggregate_slices a
      join mio.benchmark_studies s
        on s.id = a.study_id and s.owner_id = a.owner_id
      cross join lateral (
        select
          count(distinct ss.subject_id)::integer as actual_cohort,
          md5(coalesce(string_agg(distinct ss.subject_id::text, ',' order by ss.subject_id::text), '')) as actual_fingerprint
        from mio.benchmark_observations o
        join mio.benchmark_study_subjects ss
          on ss.id = o.study_subject_id
          and ss.study_id = o.study_id
          and ss.owner_id = o.owner_id
        join mio.benchmark_subjects subject
          on subject.id = ss.subject_id
          and subject.owner_id = ss.owner_id
        where o.owner_id = a.owner_id
          and o.study_id = a.study_id
          and o.metric_code = a.metric_code
          and o.catalog_version = a.catalog_version
          and o.metric_definition_version = a.metric_definition_version
          and o.period_start = a.period_start
          and o.period_end = a.period_end
          and o.dimension_key = a.dimension_key
          and o.verification_status = 'verified'
          and ss.participation_status in ('active', 'completed')
          and ss.participation_consent_status = 'accepted'
          and ss.consent_to_aggregate is true
          and (a.industry_code is null or subject.industry_code = a.industry_code)
          and (a.country_code is null or subject.country_code = a.country_code)
          and (a.size_band is null or subject.size_band = a.size_band)
          and (a.currency is null or subject.currency = a.currency)
      ) cohort
      where a.analysis_run_id = (new_row ->> 'analysis_run_id')::uuid
        and a.study_id = (new_row ->> 'study_id')::uuid
        and a.owner_id = (new_row ->> 'owner_id')::uuid
        and (
          a.status <> 'published'
          or a.cohort_size <> cohort.actual_cohort
          or a.cohort_fingerprint <> cohort.actual_fingerprint
          or cohort.actual_cohort < greatest(10, s.minimum_cohort_size)
        )
    ) then
      raise exception using errcode = '23514', message = 'benchmark_publication_cohort_revalidation_failed';
    end if;
  elsif tg_table_name = 'benchmark_studies' and new_status = 'published'
    and old_status is distinct from new_status then
    if not exists (
      select 1 from mio.benchmark_publications p
      where p.study_id = (new_row ->> 'id')::uuid
        and p.owner_id = (new_row ->> 'owner_id')::uuid
        and p.status = 'published'
    ) then
      raise exception using errcode = '23514', message = 'benchmark_study_publication_missing';
    end if;
  end if;

  if tg_table_name = 'benchmark_studies' and old_status = 'published' then
    if (new_row - array['status', 'updated_at']::text[])
      is distinct from (old_row - array['status', 'updated_at']::text[]) then
      raise exception using errcode = '23514', message = 'benchmark_published_study_immutable';
    end if;
  end if;

  -- Once a run is created its identity and input snapshot cannot drift.
  if tg_table_name = 'benchmark_analysis_runs'
    and ((new_row ->> 'run_id') is distinct from (old_row ->> 'run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')
      or (new_row ->> 'study_id') is distinct from (old_row ->> 'study_id')
      or (new_row -> 'methodology_versions') is distinct from (old_row -> 'methodology_versions')) then
    raise exception using errcode = '23514', message = 'benchmark_analysis_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_reports'
    and ((new_row ->> 'analysis_run_id') is distinct from (old_row ->> 'analysis_run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')) then
    raise exception using errcode = '23514', message = 'benchmark_report_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_publications'
    and ((new_row ->> 'analysis_run_id') is distinct from (old_row ->> 'analysis_run_id')
      or (new_row ->> 'input_fingerprint') is distinct from (old_row ->> 'input_fingerprint')
      or (new_row ->> 'idempotency_key_hash') is distinct from (old_row ->> 'idempotency_key_hash')) then
    raise exception using errcode = '23514', message = 'benchmark_publication_snapshot_immutable';
  end if;

  if tg_table_name = 'benchmark_aggregate_slices'
    and (new_row - array['status', 'published_at']::text[])
      is distinct from (old_row - array['status', 'published_at']::text[]) then
    raise exception using errcode = '23514', message = 'benchmark_aggregate_values_immutable';
  end if;

  return new;
end;
$mio$;

create trigger mio_benchmark_subjects_profile_snapshot_guard
  before update on mio.benchmark_subjects
  for each row execute function mio.prevent_benchmark_subject_profile_drift();
create trigger mio_benchmark_aggregate_slices_cohort_guard
  before insert or update on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_aggregate_cohort();

create trigger mio_benchmark_studies_initial_state
  before insert on mio.benchmark_studies
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_study_subjects_initial_state
  before insert on mio.benchmark_study_subjects
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_observations_initial_state
  before insert on mio.benchmark_observations
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_analysis_runs_initial_state
  before insert on mio.benchmark_analysis_runs
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_aggregate_slices_initial_state
  before insert on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_reports_initial_state
  before insert on mio.benchmark_reports
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();
create trigger mio_benchmark_publications_initial_state
  before insert on mio.benchmark_publications
  for each row execute function mio.enforce_benchmark_lifecycle_initial_state();

create trigger mio_benchmark_studies_lifecycle
  before update on mio.benchmark_studies
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_study_subjects_lifecycle
  before update on mio.benchmark_study_subjects
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_observations_lifecycle
  before update on mio.benchmark_observations
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_analysis_runs_lifecycle
  before update on mio.benchmark_analysis_runs
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_aggregate_slices_lifecycle
  before update on mio.benchmark_aggregate_slices
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_reports_lifecycle
  before update on mio.benchmark_reports
  for each row execute function mio.enforce_benchmark_lifecycle_transition();
create trigger mio_benchmark_publications_lifecycle
  before update on mio.benchmark_publications
  for each row execute function mio.enforce_benchmark_lifecycle_transition();

create trigger mio_benchmark_studies_set_updated_at
  before update on mio.benchmark_studies
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_subjects_set_updated_at
  before update on mio.benchmark_subjects
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_study_subjects_set_updated_at
  before update on mio.benchmark_study_subjects
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_observations_set_updated_at
  before update on mio.benchmark_observations
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_reports_set_updated_at
  before update on mio.benchmark_reports
  for each row execute function mio.set_updated_at();
create trigger mio_benchmark_publications_set_updated_at
  before update on mio.benchmark_publications
  for each row execute function mio.set_updated_at();

alter table mio.benchmark_studies enable row level security;
alter table mio.benchmark_subjects enable row level security;
alter table mio.benchmark_study_subjects enable row level security;
alter table mio.benchmark_observations enable row level security;
alter table mio.benchmark_analysis_runs enable row level security;
alter table mio.benchmark_aggregate_slices enable row level security;
alter table mio.benchmark_subject_scores enable row level security;
alter table mio.benchmark_reports enable row level security;
alter table mio.benchmark_publications enable row level security;

create policy mio_benchmark_studies_owner_select on mio.benchmark_studies
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_subjects_owner_select on mio.benchmark_subjects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_study_subjects_owner_select on mio.benchmark_study_subjects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_observations_owner_select on mio.benchmark_observations
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_analysis_runs_owner_select on mio.benchmark_analysis_runs
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_aggregate_slices_owner_select on mio.benchmark_aggregate_slices
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_subject_scores_owner_select on mio.benchmark_subject_scores
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_reports_owner_select on mio.benchmark_reports
  for select to authenticated using (owner_id = (select auth.uid()));
create policy mio_benchmark_publications_owner_select on mio.benchmark_publications
  for select to authenticated using (owner_id = (select auth.uid()));

-- The current mio schema default ACL grants authenticated arwd on new tables.
-- Explicitly remove direct writes until the owner-checked API/RPC paths exist.
revoke insert, update, delete on
  mio.benchmark_studies,
  mio.benchmark_subjects,
  mio.benchmark_study_subjects,
  mio.benchmark_observations,
  mio.benchmark_analysis_runs,
  mio.benchmark_aggregate_slices,
  mio.benchmark_subject_scores,
  mio.benchmark_reports,
  mio.benchmark_publications
from authenticated;

grant select on
  mio.benchmark_studies,
  mio.benchmark_subjects,
  mio.benchmark_study_subjects,
  mio.benchmark_observations,
  mio.benchmark_analysis_runs,
  mio.benchmark_aggregate_slices,
  mio.benchmark_subject_scores,
  mio.benchmark_reports,
  mio.benchmark_publications
to authenticated;

commit;
