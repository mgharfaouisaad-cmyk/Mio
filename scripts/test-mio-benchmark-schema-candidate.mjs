import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/mio/migrations/0006_mio_benchmark_foundation.sql", import.meta.url),
  "utf8",
);

const tables = [
  "benchmark_studies",
  "benchmark_subjects",
  "benchmark_study_subjects",
  "benchmark_observations",
  "benchmark_analysis_runs",
  "benchmark_aggregate_slices",
  "benchmark_subject_scores",
  "benchmark_reports",
  "benchmark_publications",
];

test("Benchmark candidate is atomic and remains isolated in the Mio schema", () => {
  assert.match(migration.trimStart(), /^-- CANDIDATE ONLY/);
  assert.match(migration, /begin;/i);
  assert.match(migration, /commit;/i);
  assert.doesNotMatch(migration, /public\.benchmark_/i);
  assert.doesNotMatch(migration, /create table\s+public\./i);
  assert.doesNotMatch(migration, /security\s+definer/i);
  assert.doesNotMatch(migration, /service_role|to\s+anon/i);
  assert.doesNotMatch(migration, /insert\s+into\s+storage\./i);
});

test("every Benchmark table is owner-scoped and has RLS plus an authenticated owner policy", () => {
  for (const table of tables) {
    const definition = migration.match(new RegExp(
      "create table mio\\." + table + " \\(([\\s\\S]*?)\\n\\);",
      "i",
    ));
    assert.ok(definition, "missing table " + table);
    assert.match(definition[1], /owner_id uuid not null references auth\.users\(id\)/i, table + " owner FK");
    assert.match(migration, new RegExp("alter table mio\\." + table + " enable row level security", "i"));
    assert.match(migration, new RegExp("create policy mio_" + table + "_owner_select on mio\\." + table, "i"));
  }
});

test("study/project and child relations preserve composite owner foreign keys", () => {
  assert.match(migration, /foreign key \(project_id, owner_id\) references mio\.projects\(id, owner_id\)/i);
  assert.match(migration, /foreign key \(study_id, owner_id\) references mio\.benchmark_studies\(id, owner_id\)/i);
  assert.match(migration, /foreign key \(subject_id, owner_id\) references mio\.benchmark_subjects\(id, owner_id\)/i);
  assert.match(migration, /foreign key \(study_subject_id, study_id, owner_id\)[\s\S]*?references mio\.benchmark_study_subjects\(id, study_id, owner_id\)/i);
  assert.match(migration, /foreign key \(analysis_run_id, study_id, owner_id\)[\s\S]*?references mio\.benchmark_analysis_runs\(id, study_id, owner_id\)/i);
});

test("candidate grants read access only until reviewed write paths exist", () => {
  assert.match(migration, /grant select on[\\s\\S]*?to authenticated;/i);
  assert.doesNotMatch(migration, /grant[^;]*(?:insert|update|delete)/i);
  assert.doesNotMatch(migration, /for all to authenticated/i);
});

test("invitation hashes and consent coupling have database constraints", () => {
  assert.match(migration, /invitation_token_hash ~ '\\^\[0-9a-f\]\\{64\\}\
  assert.match(migration, /not consent_to_aggregate or participation_consent_status = 'accepted'/i);
  assert.match(migration, /participation_status not in \('active', 'completed'\) or participation_consent_status = 'accepted'/i);
  assert.match(migration, /participation_status <> 'withdrawn' or participation_consent_status = 'withdrawn'/i);
  assert.match(migration, /verification_status in \('unverified', 'verified', 'rejected'\)/i);
  assert.match(migration, /cohort_size integer not null check \(cohort_size >= 10\)/i);
  assert.match(migration, /peer_count integer not null check \(peer_count >= 10\)/i);
  assert.match(migration, /status <> 'completed'[\s\S]*?checksum ~ '\^\[0-9a-f\]\{64\}\
  assert.match(migration, /unique \(owner_id, study_id, idempotency_key_hash\)/i);
});
/i);
  assert.match(migration, /status = 'completed' and completed_at is not null/i);
  assert.match(migration, /unique \(owner_id, study_id, idempotency_key_hash\)/i);
});
/i);
  assert.match(migration, /not consent_to_aggregate or participation_consent_status = 'accepted'/i);
});

test("consent, verification, privacy and report publication constraints are explicit", () => {
  assert.match(migration, /not consent_to_aggregate or participation_consent_status = 'accepted'/i);
  assert.match(migration, /participation_status not in \('active', 'completed'\) or participation_consent_status = 'accepted'/i);
  assert.match(migration, /participation_status <> 'withdrawn' or participation_consent_status = 'withdrawn'/i);
  assert.match(migration, /verification_status in \('unverified', 'verified', 'rejected'\)/i);
  assert.match(migration, /cohort_size integer not null check \(cohort_size >= 10\)/i);
  assert.match(migration, /peer_count integer not null check \(peer_count >= 10\)/i);
  assert.match(migration, /status <> 'completed'[\s\S]*?checksum ~ '\^\[0-9a-f\]\{64\}\
  assert.match(migration, /unique \(owner_id, study_id, idempotency_key_hash\)/i);
});
/i);
  assert.match(migration, /status = 'completed' and completed_at is not null/i);
  assert.match(migration, /unique \(owner_id, study_id, idempotency_key_hash\)/i);
});
