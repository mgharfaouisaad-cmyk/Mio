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
    foreign key (subject_id, owner_id) references mio.benchmark_subjects(id, owner_id) on delete cascade,
  constraint mio_benchmark_study_subjects_invite_ck
    check (invitation_token_hash is null or invitation_token_hash ~ '^[0-9a-f]{64}
);

create table mio.benchmark_observations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  study_subject_id uuid not null,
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
  reviewed_by uuid references auth.users(id) on delete set null,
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
  constraint mio_benchmark_reports_run_uq unique (analysis_run_id, owner_id),
  constraint mio_benchmark_reports_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_reports_completed_ck
    check (
      status <> 'completed'
      or (
        storage_path is not null and char_length(btrim(storage_path)) > 0
        and checksum ~ '^[0-9a-f]{64}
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
    foreign key (report_id, study_id, owner_id)
    references mio.benchmark_reports(id, study_id, owner_id) on delete restrict,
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

alter table mio.benchmark_studies enable row level security;
alter table mio.benchmark_subjects enable row level security;
alter table mio.benchmark_study_subjects enable row level security;
alter table mio.benchmark_observations enable row level security;
alter table mio.benchmark_analysis_runs enable row level security;
alter table mio.benchmark_aggregate_slices enable row level security;
alter table mio.benchmark_subject_scores enable row level security;
alter table mio.benchmark_reports enable row level security;
alter table mio.benchmark_publications enable row level security;

create policy mio_benchmark_studies_owner_all on mio.benchmark_studies
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_subjects_owner_all on mio.benchmark_subjects
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_study_subjects_owner_all on mio.benchmark_study_subjects
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_observations_owner_all on mio.benchmark_observations
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_analysis_runs_owner_all on mio.benchmark_analysis_runs
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_aggregate_slices_owner_all on mio.benchmark_aggregate_slices
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_subject_scores_owner_all on mio.benchmark_subject_scores
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_reports_owner_all on mio.benchmark_reports
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_publications_owner_all on mio.benchmark_publications
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

grant select, insert, update, delete on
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
  reviewed_by uuid references auth.users(id) on delete set null,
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
  constraint mio_benchmark_observations_review_ck
    check (
      (verification_status = 'unverified' and reviewed_by is null and reviewed_at is null)
      or (verification_status in ('verified', 'rejected') and reviewed_at is not null)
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
    foreign key (study_id, owner_id) references mio.benchmark_studies(id, owner_id) on delete cascade
);

create table mio.benchmark_aggregate_slices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  metric_code text not null,
  period_start date not null,
  period_end date not null,
  dimension_key text not null,
  industry_code text,
  country_code text,
  size_band text,
  currency text,
  cohort_size integer not null check (cohort_size >= 10),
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
  period_start date not null,
  period_end date not null,
  dimension_key text not null,
  observed_value numeric not null,
  peer_count integer not null check (peer_count >= 10),
  percentile_rank numeric not null check (percentile_rank between 0 and 100),
  performance_score numeric check (performance_score between 0 and 100),
  comparison_median numeric not null,
  gap_from_median_pct numeric,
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
  constraint mio_benchmark_reports_run_uq unique (analysis_run_id, owner_id),
  constraint mio_benchmark_reports_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_reports_completed_ck
    check (status <> 'completed' or (storage_path is not null and checksum is not null))
);

create table mio.benchmark_publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  report_id uuid not null,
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
    foreign key (report_id, study_id, owner_id)
    references mio.benchmark_reports(id, study_id, owner_id) on delete restrict,
  constraint mio_benchmark_publications_status_ck
    check ((status = 'published' and published_at is not null) or (status <> 'published' and published_at is null))
);

create index mio_benchmark_studies_owner_project_status_idx
  on mio.benchmark_studies(owner_id, project_id, status, updated_at desc);
create index mio_benchmark_study_subjects_owner_study_status_idx
  on mio.benchmark_study_subjects(owner_id, study_id, participation_status);
create index mio_benchmark_observations_owner_study_metric_period_idx
  on mio.benchmark_observations(owner_id, study_id, metric_code, period_start, period_end);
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

alter table mio.benchmark_studies enable row level security;
alter table mio.benchmark_subjects enable row level security;
alter table mio.benchmark_study_subjects enable row level security;
alter table mio.benchmark_observations enable row level security;
alter table mio.benchmark_analysis_runs enable row level security;
alter table mio.benchmark_aggregate_slices enable row level security;
alter table mio.benchmark_subject_scores enable row level security;
alter table mio.benchmark_reports enable row level security;
alter table mio.benchmark_publications enable row level security;

create policy mio_benchmark_studies_owner_all on mio.benchmark_studies
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_subjects_owner_all on mio.benchmark_subjects
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_study_subjects_owner_all on mio.benchmark_study_subjects
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_observations_owner_all on mio.benchmark_observations
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_analysis_runs_owner_all on mio.benchmark_analysis_runs
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_aggregate_slices_owner_all on mio.benchmark_aggregate_slices
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_subject_scores_owner_all on mio.benchmark_subject_scores
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_reports_owner_all on mio.benchmark_reports
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_publications_owner_all on mio.benchmark_publications
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

grant select, insert, update, delete on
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
    foreign key (report_id, study_id, owner_id)
    references mio.benchmark_reports(id, study_id, owner_id) on delete restrict,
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

alter table mio.benchmark_studies enable row level security;
alter table mio.benchmark_subjects enable row level security;
alter table mio.benchmark_study_subjects enable row level security;
alter table mio.benchmark_observations enable row level security;
alter table mio.benchmark_analysis_runs enable row level security;
alter table mio.benchmark_aggregate_slices enable row level security;
alter table mio.benchmark_subject_scores enable row level security;
alter table mio.benchmark_reports enable row level security;
alter table mio.benchmark_publications enable row level security;

create policy mio_benchmark_studies_owner_all on mio.benchmark_studies
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_subjects_owner_all on mio.benchmark_subjects
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_study_subjects_owner_all on mio.benchmark_study_subjects
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_observations_owner_all on mio.benchmark_observations
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_analysis_runs_owner_all on mio.benchmark_analysis_runs
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_aggregate_slices_owner_all on mio.benchmark_aggregate_slices
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_subject_scores_owner_all on mio.benchmark_subject_scores
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_reports_owner_all on mio.benchmark_reports
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_publications_owner_all on mio.benchmark_publications
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

grant select, insert, update, delete on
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
  reviewed_by uuid references auth.users(id) on delete set null,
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
  constraint mio_benchmark_observations_review_ck
    check (
      (verification_status = 'unverified' and reviewed_by is null and reviewed_at is null)
      or (verification_status in ('verified', 'rejected') and reviewed_at is not null)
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
    foreign key (study_id, owner_id) references mio.benchmark_studies(id, owner_id) on delete cascade
);

create table mio.benchmark_aggregate_slices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  metric_code text not null,
  period_start date not null,
  period_end date not null,
  dimension_key text not null,
  industry_code text,
  country_code text,
  size_band text,
  currency text,
  cohort_size integer not null check (cohort_size >= 10),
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
  period_start date not null,
  period_end date not null,
  dimension_key text not null,
  observed_value numeric not null,
  peer_count integer not null check (peer_count >= 10),
  percentile_rank numeric not null check (percentile_rank between 0 and 100),
  performance_score numeric check (performance_score between 0 and 100),
  comparison_median numeric not null,
  gap_from_median_pct numeric,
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
  constraint mio_benchmark_reports_run_uq unique (analysis_run_id, owner_id),
  constraint mio_benchmark_reports_run_fk
    foreign key (analysis_run_id, study_id, owner_id)
    references mio.benchmark_analysis_runs(id, study_id, owner_id) on delete cascade,
  constraint mio_benchmark_reports_completed_ck
    check (status <> 'completed' or (storage_path is not null and checksum is not null))
);

create table mio.benchmark_publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_id uuid not null,
  analysis_run_id uuid not null,
  report_id uuid not null,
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
    foreign key (report_id, study_id, owner_id)
    references mio.benchmark_reports(id, study_id, owner_id) on delete restrict,
  constraint mio_benchmark_publications_status_ck
    check ((status = 'published' and published_at is not null) or (status <> 'published' and published_at is null))
);

create index mio_benchmark_studies_owner_project_status_idx
  on mio.benchmark_studies(owner_id, project_id, status, updated_at desc);
create index mio_benchmark_study_subjects_owner_study_status_idx
  on mio.benchmark_study_subjects(owner_id, study_id, participation_status);
create index mio_benchmark_observations_owner_study_metric_period_idx
  on mio.benchmark_observations(owner_id, study_id, metric_code, period_start, period_end);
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

alter table mio.benchmark_studies enable row level security;
alter table mio.benchmark_subjects enable row level security;
alter table mio.benchmark_study_subjects enable row level security;
alter table mio.benchmark_observations enable row level security;
alter table mio.benchmark_analysis_runs enable row level security;
alter table mio.benchmark_aggregate_slices enable row level security;
alter table mio.benchmark_subject_scores enable row level security;
alter table mio.benchmark_reports enable row level security;
alter table mio.benchmark_publications enable row level security;

create policy mio_benchmark_studies_owner_all on mio.benchmark_studies
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_subjects_owner_all on mio.benchmark_subjects
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_study_subjects_owner_all on mio.benchmark_study_subjects
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_observations_owner_all on mio.benchmark_observations
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_analysis_runs_owner_all on mio.benchmark_analysis_runs
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_aggregate_slices_owner_all on mio.benchmark_aggregate_slices
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_subject_scores_owner_all on mio.benchmark_subject_scores
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_reports_owner_all on mio.benchmark_reports
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mio_benchmark_publications_owner_all on mio.benchmark_publications
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

grant select, insert, update, delete on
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
