import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/mio/candidates/0006_mio_benchmark_foundation.sql", import.meta.url),
  "utf8",
);


function hasBalancedSqlDelimiters(sql) {
  let inString = false;
  let inLineComment = false;
  let dollarTag = null;
  let depth = 0;
  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index];
    const next = sql[index + 1];

    if (dollarTag) {
      if (sql.startsWith(dollarTag, index)) {
        index += dollarTag.length - 1;
        dollarTag = null;
      }
      continue;
    }

    if (char === "\n") {
      inLineComment = false;
      continue;
    }
    if (inLineComment) continue;
    if (!inString && char === "-" && next === "-") {
      inLineComment = true;
      index += 1;
      continue;
    }
    if (!inString && char === "$") {
      const tag = sql.slice(index).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (tag) {
        dollarTag = tag[0];
        index += dollarTag.length - 1;
        continue;
      }
    }
    if (char === "'") {
      if (inString && next === "'") {
        index += 1;
        continue;
      }
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (char === "(") depth += 1;
    if (char === ")") {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return !inString && dollarTag === null && depth === 0;
}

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

test("Benchmark schema candidate is atomic and isolated in Mio", () => {
  assert.match(migration.trimStart(), /^-- CANDIDATE ONLY/);
  assert.match(migration, /begin;/i);
  assert.match(migration, /commit;/i);
  assert.doesNotMatch(migration, /public\.benchmark_/i);
  assert.doesNotMatch(migration, /create table\s+public\./i);
  assert.doesNotMatch(migration, /security\s+definer/i);
  assert.doesNotMatch(migration, /service_role|to\s+anon/i);
  assert.doesNotMatch(migration, /insert\s+into\s+storage\./i);
});

test("all nine tables carry owner_id, RLS and an authenticated owner SELECT policy", () => {
  for (const table of tables) {
    const definition = migration.match(new RegExp(
      "create table mio\\." + table + " \\(([\\s\\S]*?)\\n\\);",
      "i",
    ));
    assert.ok(definition, "missing table " + table);
    assert.match(definition[1], /owner_id uuid not null references auth\.users\(id\)/i, table + " owner FK");
    assert.ok(migration.includes("alter table mio." + table + " enable row level security"));
    assert.ok(migration.includes("create policy mio_" + table + "_owner_select on mio." + table));
    assert.ok(migration.includes("for select to authenticated using (owner_id = (select auth.uid()))"));
  }
});

test("project and child foreign keys preserve owner boundaries", () => {
  assert.ok(migration.includes("foreign key (project_id, owner_id) references mio.projects(id, owner_id)"));
  assert.ok(migration.includes("foreign key (study_id, owner_id) references mio.benchmark_studies(id, owner_id)"));
  assert.ok(migration.includes("foreign key (subject_id, owner_id) references mio.benchmark_subjects(id, owner_id)"));
  assert.ok(migration.includes("foreign key (study_subject_id, study_id, owner_id)"));
  assert.ok(migration.includes("references mio.benchmark_study_subjects(id, study_id, owner_id)"));
  assert.ok(migration.includes("foreign key (analysis_run_id, study_id, owner_id)"));
  assert.ok(migration.includes("references mio.benchmark_analysis_runs(id, study_id, owner_id)"));
});

test("publication report must belong to the exact analysis run", () => {
  assert.ok(migration.includes("unique (id, analysis_run_id, study_id, owner_id)"));
  assert.match(
    migration,
    /foreign key \(report_id, analysis_run_id, study_id, owner_id\)\s+references mio\.benchmark_reports\(id, analysis_run_id, study_id, owner_id\)/i,
  );
});

test("benchmark lifecycle state machines are enforced by invoker triggers", () => {
  assert.match(migration, /create function mio\.enforce_benchmark_lifecycle_transition\(\)[\s\S]*?language plpgsql[\s\S]*?set search_path = pg_catalog, mio/i);
  assert.match(migration, /old_status := old_row ->> 'participation_status'[\s\S]*?new_status := new_row ->> 'participation_status'/i);
  assert.match(migration, /old_status := old_row ->> 'verification_status'[\s\S]*?new_status := new_row ->> 'verification_status'/i);

  for (const trigger of [
    "benchmark_studies",
    "benchmark_study_subjects",
    "benchmark_observations",
    "benchmark_analysis_runs",
    "benchmark_aggregate_slices",
    "benchmark_reports",
    "benchmark_publications",
  ]) {
    assert.ok(migration.includes("create trigger mio_" + trigger + "_lifecycle"));
  }

  assert.match(migration, /old_status = 'draft' and new_status = 'collecting'/);
  assert.match(migration, /old_status = 'collecting' and new_status = 'analyzing'/);
  assert.match(migration, /old_status = 'analyzing' and new_status in \('collecting', 'published'\)/);
  assert.match(migration, /old_status = 'queued' and new_status in \('running', 'failed'\)/);
  assert.match(migration, /old_status = 'running' and new_status in \('completed', 'failed'\)/);
  assert.match(migration, /old_status = 'not_started' and new_status = 'running'/);
  assert.match(migration, /old_status = 'pending' and new_status = 'running'/);
  assert.match(migration, /create function mio\.enforce_benchmark_lifecycle_initial_state\(\)/);
  assert.match(migration, /benchmark_lifecycle_initial_state_invalid/);
  for (const initialState of [
    "expected_status := 'draft'",
    "expected_status := 'invited'",
    "expected_status := 'unverified'",
    "expected_status := 'queued'",
    "expected_status := 'not_started'",
    "expected_status := 'pending'",
  ]) {
    assert.ok(migration.includes(initialState), "missing initial lifecycle state " + initialState);
  }
  for (const trigger of [
    "benchmark_studies",
    "benchmark_study_subjects",
    "benchmark_observations",
    "benchmark_analysis_runs",
    "benchmark_aggregate_slices",
    "benchmark_reports",
    "benchmark_publications",
  ]) {
    assert.ok(migration.includes("create trigger mio_" + trigger + "_initial_state"));
  }

  assert.match(migration, /benchmark_lifecycle_transition_invalid/);
  assert.match(migration, /benchmark_lifecycle_terminal_state_immutable/);
  assert.match(migration, /benchmark_analysis_snapshot_immutable/);
  assert.match(migration, /benchmark_aggregate_values_immutable/);
  assert.match(migration, /benchmark_publication_artifact_precondition_failed/);
  assert.match(migration, /benchmark_run_study_not_analyzing/);
  assert.match(migration, /benchmark_report_run_not_completed/);
  assert.match(migration, /benchmark_publication_artifact_not_ready/);
  assert.match(migration, /benchmark_study_publication_missing/);
  assert.match(migration, /benchmark_published_study_immutable/);
  assert.match(migration, /mio_benchmark_reports_storage_path_ck/);
  assert.match(migration, /owner_id::text \|\| '\/' \|\| study_id::text \|\| '\/' \|\| analysis_run_id::text/);
  assert.match(migration, /mio_benchmark_reports_failed_cleanup_ck/);
});

test("aggregate cohort counts require distinct verified and consented subjects", () => {
  assert.match(migration, /create function mio\.enforce_benchmark_aggregate_cohort\(\)/);
  assert.match(migration, /count\(distinct ss\.subject_id\)::integer/);
  assert.match(migration, /o\.verification_status = 'verified'/);
  assert.match(migration, /ss\.participation_consent_status = 'accepted'/);
  assert.match(migration, /ss\.consent_to_aggregate is true/);
  assert.match(migration, /ss\.participation_status in \('active', 'completed'\)/);
  assert.match(migration, /actual_cohort < greatest\(10, study_minimum\)/);
  assert.match(migration, /new\.cohort_size := actual_cohort/);
  assert.match(migration, /cohort_fingerprint text not null check/);
  assert.match(migration, /md5\(coalesce\(string_agg\(distinct ss\.subject_id::text/);
  assert.match(migration, /old\.cohort_fingerprint is distinct from actual_fingerprint/);
  assert.match(migration, /benchmark_aggregate_cohort_changed_reanalysis_required/);
  assert.match(migration, /a\.cohort_fingerprint <> cohort\.actual_fingerprint/);
  assert.match(migration, /benchmark_aggregate_slices_cohort_guard/);
  assert.match(migration, /benchmark_publication_cohort_revalidation_failed/);
  assert.match(migration, /for update/);
  assert.match(migration, /benchmark_subject_profile_linked_immutable/);
  assert.match(migration, /benchmark_participant_study_not_open/);
  assert.match(migration, /benchmark_observation_participant_not_active_or_consented/);
  assert.match(migration, /benchmark_run_study_not_analyzing/);
  assert.match(migration, /benchmark_report_run_not_completed/);
  assert.match(migration, /benchmark_aggregate_run_not_completed/);
  assert.match(migration, /benchmark_publication_study_not_analyzing/);
  assert.match(migration, /from mio\.benchmark_subjects subject[\s\S]*?for update/i);
  assert.match(migration, /from mio\.benchmark_studies s[\s\S]*?for update/i);
  assert.match(migration, /references mio\.benchmark_subjects\(id, owner_id\) on delete restrict/);
  assert.doesNotMatch(migration, /create function mio\.count_benchmark_eligible_cohort/i);
});

test("candidate grants read-only access until authenticated write paths are reviewed", () => {
  assert.match(migration, /revoke insert, update, delete on[\s\S]*?from authenticated;/i);
  assert.match(migration, /grant select on[\s\S]*?to authenticated;/i);
  assert.doesNotMatch(migration, /^\\s*grant\\b[^;]*(insert|update|delete)/im);
  assert.doesNotMatch(migration, /for all to authenticated/i);
  assert.doesNotMatch(migration, /for (insert|update|delete) to authenticated/i);
});

test("consent, evidence review, privacy and immutable artifact fingerprints are constrained", () => {
  assert.ok(migration.includes("invitation_token_hash ~ '^[0-9a-f]{64}$'"));
  assert.ok(migration.includes("not consent_to_aggregate or participation_consent_status = 'accepted'"));
  assert.ok(migration.includes("participation_status not in ('active', 'completed') or participation_consent_status = 'accepted'"));
  assert.ok(migration.includes("participation_status <> 'withdrawn' or participation_consent_status = 'withdrawn'"));
  assert.ok(migration.includes("verification_status in ('unverified', 'verified', 'rejected')"));
  assert.ok(migration.includes("cohort_size integer not null check (cohort_size >= 10)"));
  assert.ok(migration.includes("peer_count integer not null check (peer_count >= 10)"));
  assert.ok(migration.includes("input_fingerprint ~ '^[0-9a-f]{64}$'"));
  assert.ok(migration.includes("checksum ~ '^[0-9a-f]{64}$'"));
  assert.ok(migration.includes("unique (owner_id, study_id, idempotency_key_hash)"));
  assert.ok(migration.includes("create unique index mio_benchmark_observations_owner_request_uidx"));
  assert.ok(migration.includes("on mio.benchmark_observations(owner_id, request_id)"));
  assert.match(migration, /mio_benchmark_observations_owner_request_uidx[\s\S]*?where request_id is not null/i);
});


test("lifecycle trigger functions use paired PostgreSQL dollar-quote delimiters", () => {
  assert.equal(migration.split("as $mio$").length - 1, 4);
  assert.equal(migration.split("$mio$;").length - 1, 4);
  assert.doesNotMatch(migration, /as \$(?!mio\$)/i);
});

test("candidate SQL has balanced strings and parentheses and one transaction", () => {
  assert.equal(hasBalancedSqlDelimiters(migration), true);
  assert.equal(migration.split("begin;").length - 1, 1);
  assert.equal(migration.split("commit;").length - 1, 1);
  assert.equal(migration.split("create table mio.").length - 1, 9);
  assert.equal(migration.split("enable row level security").length - 1, 9);
  assert.equal(migration.split("create policy mio_benchmark_").length - 1, 9);
});

test("mutable tables maintain updated_at using the existing Mio trigger function", () => {
  for (const table of [
    "benchmark_studies",
    "benchmark_subjects",
    "benchmark_study_subjects",
    "benchmark_observations",
    "benchmark_reports",
    "benchmark_publications",
  ]) {
    assert.ok(migration.includes("create trigger mio_" + table + "_set_updated_at"));
    assert.ok(migration.includes("before update on mio." + table));
  }
  assert.ok(migration.includes("execute function mio.set_updated_at()"));
});
