import test from "node:test";
import assert from "node:assert/strict";
import {
  BenchmarkPersistenceContractError,
  mapBenchmarkStudyRow,
  mapBenchmarkSubjectRow,
  mapBenchmarkStudySubjectRow,
  mapBenchmarkObservationRow,
  mapBenchmarkAnalysisRunRow,
  mapBenchmarkAggregateSliceRow,
  mapBenchmarkReportRow,
  mapBenchmarkPublicationRow,
  mapBenchmarkSubjectScoreRow,
} from "../src/lib/mio/benchmark-persistence-adapter.mjs";

const OWNER = "10000000-0000-4000-8000-000000000001";
const PROJECT = "20000000-0000-4000-8000-000000000002";
const STUDY = "30000000-0000-4000-8000-000000000003";
const SUBJECT = "40000000-0000-4000-8000-000000000004";
const STUDY_SUBJECT = "50000000-0000-4000-8000-000000000005";
const OBSERVATION = "60000000-0000-4000-8000-000000000006";
const RUN = "70000000-0000-4000-8000-000000000007";
const RUN_ID = "80000000-0000-4000-8000-000000000008";
const REPORT = "90000000-0000-4000-8000-000000000009";
const PUBLICATION = "a0000000-0000-4000-8000-00000000000a";
const FINGERPRINT = "a".repeat(64);
const CHECKSUM = "b".repeat(64);
const NOW = "2027-01-02T10:00:00.000Z";

function studyRow(overrides = {}) {
  return {
    id: STUDY, owner_id: OWNER, project_id: PROJECT, name: "Pilot",
    description: "", catalog_version: "benchmark-catalog-v1",
    industry_code: "activity_auto_parts", country_code: "MA",
    visibility: "aggregated", status: "draft",
    period_start: "2026-01-01", period_end: "2026-12-31",
    minimum_cohort_size: 10, created_at: NOW, updated_at: NOW,
    ...overrides,
  };
}

function subjectRow(overrides = {}) {
  return {
    id: SUBJECT, owner_id: OWNER, name: "Company A",
    industry_code: "activity_auto_parts", country_code: "MA",
    size_band: "small", currency: "MAD", created_at: NOW, updated_at: NOW,
    ...overrides,
  };
}

function studySubjectRow(overrides = {}) {
  return {
    id: STUDY_SUBJECT, owner_id: OWNER, study_id: STUDY, subject_id: SUBJECT,
    participation_status: "active", participation_consent_status: "accepted",
    consent_to_aggregate: true, consent_version: "consent-v1",
    invited_at: NOW, accepted_at: NOW, withdrawn_at: null,
    ...overrides,
  };
}

function observationRow(overrides = {}) {
  return {
    id: OBSERVATION, owner_id: OWNER, study_id: STUDY, study_subject_id: STUDY_SUBJECT,
    metric_code: "attendance_rate", catalog_version: "benchmark-catalog-v1",
    metric_definition_version: 1, request_id: "b0000000-0000-4000-8000-00000000000b", numeric_value: "94.5",
    period_start: "2026-01-01", period_end: "2026-12-31",
    dimensions: { country_code: "MA" }, dimension_key: '{"country_code":"MA"}',
    source_title: "Annual report", source_url: "https://example.com/report.pdf",
    verification_status: "unverified", review_note: null, reviewed_by: null,
    reviewed_at: null, created_at: NOW, updated_at: NOW,
    ...overrides,
  };
}

function aggregateRow(overrides = {}) {
  return {
    id: OBSERVATION, owner_id: OWNER, study_id: STUDY, analysis_run_id: RUN,
    metric_code: "attendance_rate", catalog_version: "benchmark-catalog-v1",
    metric_definition_version: 1, period_start: "2026-01-01", period_end: "2026-12-31",
    dimension_key: '{"country_code":"MA"}', industry_code: "education",
    country_code: "MA", size_band: "small", currency: "MAD", cohort_size: 12,
    cohort_fingerprint: "a".repeat(32),
    mean_value: "91.2", median_value: "92", percentile_25: "88",
    percentile_75: "96", percentile_90: "98", standard_deviation: "3.2",
    methodology_version: "1.3", status: "draft", published_at: null,
    ...overrides,
  };
}

test("study and subject adapters enforce owner and exact project scope", () => {
  assert.equal(mapBenchmarkStudyRow(studyRow(), { ownerId: OWNER, projectId: PROJECT }).projectId, PROJECT);
  assert.equal(mapBenchmarkStudyRow(studyRow({ project_id: null }), { ownerId: OWNER, projectId: null }).projectId, null);
  assert.equal(mapBenchmarkSubjectRow(subjectRow(), { ownerId: OWNER }).name, "Company A");
  assert.throws(
    () => mapBenchmarkStudyRow(studyRow(), { ownerId: OWNER, projectId: null }),
    error => error instanceof BenchmarkPersistenceContractError && error.code === "benchmark_project_scope_mismatch",
  );
  assert.throws(
    () => mapBenchmarkStudyRow(studyRow(), { ownerId: OWNER }),
    /benchmark_expected_project_scope_missing/,
  );
  assert.throws(
    () => mapBenchmarkStudyRow(studyRow(), { ownerId: "b0000000-0000-4000-8000-00000000000b", projectId: PROJECT }),
    /benchmark_owner_scope_mismatch/,
  );
});

test("participant adapter keeps participation and aggregation consent separate", () => {
  assert.equal(mapBenchmarkStudySubjectRow(studySubjectRow(), { ownerId: OWNER, studyId: STUDY }).consentToAggregate, true);
  assert.throws(
    () => mapBenchmarkStudySubjectRow(studySubjectRow({ consent_to_aggregate: true, participation_consent_status: "pending" }), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_aggregation_consent_without_participation_consent/,
  );
  assert.throws(
    () => mapBenchmarkStudySubjectRow(studySubjectRow({ participation_status: "active", participation_consent_status: "pending", consent_to_aggregate: false }), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_active_participant_without_consent/,
  );
});

test("observation adapter validates owner, study, evidence, dates and review completeness", () => {
  const mapped = mapBenchmarkObservationRow(observationRow(), { ownerId: OWNER, studyId: STUDY });
  assert.equal(mapped.numericValue, 94.5);
  assert.equal(mapped.requestId, "b0000000-0000-4000-8000-00000000000b");
  assert.equal(mapped.verificationStatus, "unverified");
  assert.equal(mapBenchmarkObservationRow(observationRow({ request_id: null }), { ownerId: OWNER, studyId: STUDY }).requestId, null);
  assert.throws(
    () => mapBenchmarkObservationRow(observationRow({ request_id: "not-a-uuid" }), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_observation_request_id_invalid/,
  );
  assert.throws(
    () => mapBenchmarkObservationRow(observationRow({ owner_id: SUBJECT }), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_owner_scope_mismatch/,
  );
  assert.throws(
    () => mapBenchmarkObservationRow(observationRow({ study_id: SUBJECT }), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_study_scope_mismatch/,
  );
  assert.throws(
    () => mapBenchmarkObservationRow(observationRow({ source_url: "javascript:alert(1)" }), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_source_url_invalid/,
  );
  assert.throws(
    () => mapBenchmarkObservationRow(observationRow({ verification_status: "verified" }), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_final_observation_review_incomplete/,
  );
  assert.throws(
    () => mapBenchmarkObservationRow(observationRow({ period_start: "2026-02-30" }), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_observation_period_invalid/,
  );
});

test("analysis, aggregate, report and publication adapters preserve immutable hashes and privacy", () => {
  const run = mapBenchmarkAnalysisRunRow({
    id: RUN, owner_id: OWNER, study_id: STUDY, run_id: RUN_ID,
    input_fingerprint: FINGERPRINT, status: "completed",
    methodology_versions: { aggregation: "1.3", scoring: "1.2" },
    summary: {}, started_at: NOW, completed_at: NOW, created_at: NOW,
  }, { ownerId: OWNER, studyId: STUDY });
  assert.equal(run.inputFingerprint, FINGERPRINT);

  const aggregate = mapBenchmarkAggregateSliceRow(aggregateRow(), {
    ownerId: OWNER, studyId: STUDY, studyMinimumCohortSize: 12, metricMinimumSampleSize: 10,
    methodologyApproved: true,
  });
  assert.equal(aggregate.cohortSize, 12);
  assert.equal(aggregate.cohortFingerprint, "a".repeat(32));
  assert.throws(
    () => mapBenchmarkAggregateSliceRow(aggregateRow({ cohort_fingerprint: "invalid" }), { ownerId: OWNER, studyId: STUDY, methodologyApproved: true }),
    /benchmark_aggregate_cohort_fingerprint_invalid/,
  );
  assert.equal(aggregate.mean, 91.2);
  assert.throws(
    () => mapBenchmarkAggregateSliceRow(aggregateRow({ cohort_size: 11 }), { ownerId: OWNER, studyId: STUDY, studyMinimumCohortSize: 12, methodologyApproved: true }),
    /benchmark_aggregate_below_privacy_threshold/,
  );
  assert.throws(
    () => mapBenchmarkAggregateSliceRow(aggregateRow({ percentile_25: "97" }), { ownerId: OWNER, studyId: STUDY, methodologyApproved: true }),
    /benchmark_aggregate_percentile_order_invalid/,
  );

  const report = mapBenchmarkReportRow({
    id: REPORT, owner_id: OWNER, study_id: STUDY, analysis_run_id: RUN,
    input_fingerprint: FINGERPRINT, status: "completed",
    storage_path: OWNER + "/" + STUDY + "/" + RUN + "/report.pdf",
    checksum: CHECKSUM, error_code: null, created_at: NOW, updated_at: NOW,
  }, { ownerId: OWNER, studyId: STUDY });
  assert.equal(report.checksum, CHECKSUM);
  assert.throws(
    () => mapBenchmarkReportRow({
      id: REPORT, owner_id: OWNER, study_id: STUDY, analysis_run_id: RUN,
      input_fingerprint: FINGERPRINT, status: "completed",
      storage_path: SUBJECT + "/" + STUDY + "/" + RUN + "/report.pdf",
      checksum: CHECKSUM, error_code: null, created_at: NOW, updated_at: NOW,
    }, { ownerId: OWNER, studyId: STUDY }),
    /benchmark_report_storage_path_scope_mismatch/,
  );

  const publication = mapBenchmarkPublicationRow({
    id: PUBLICATION, owner_id: OWNER, study_id: STUDY, analysis_run_id: RUN,
    report_id: REPORT, input_fingerprint: FINGERPRINT, idempotency_key_hash: CHECKSUM,
    status: "published", published_at: NOW,
  }, { ownerId: OWNER, studyId: STUDY, methodologyApproved: true });
  assert.equal(publication.status, "published");
  assert.throws(
    () => mapBenchmarkPublicationRow({
      id: PUBLICATION, owner_id: OWNER, study_id: STUDY, analysis_run_id: RUN,
      report_id: REPORT, input_fingerprint: FINGERPRINT, idempotency_key_hash: CHECKSUM,
      status: "published", published_at: NOW,
    }, { ownerId: OWNER, studyId: STUDY }),
    /benchmark_methodology_not_approved/,
  );
});

test("individual scores require explicit private-view authorization and valid score bounds", () => {
  const row = {
    id: OBSERVATION, owner_id: OWNER, study_id: STUDY, analysis_run_id: RUN,
    study_subject_id: STUDY_SUBJECT, metric_code: "attendance_rate",
    catalog_version: "benchmark-catalog-v1", metric_definition_version: 1,
    period_start: "2026-01-01", period_end: "2026-12-31",
    dimension_key: '{"country_code":"MA"}', observed_value: "94.5",
    peer_count: 12, percentile_rank: 75, performance_score: 75,
    comparison_median: 90, gap_from_median_pct: 5,
    metric_direction: "higher_is_better", methodology_version: "1.2",
  };
  assert.throws(
    () => mapBenchmarkSubjectScoreRow(row, { ownerId: OWNER, studyId: STUDY }),
    /benchmark_individual_score_view_not_allowed/,
  );
  assert.equal(mapBenchmarkSubjectScoreRow(row, { ownerId: OWNER, studyId: STUDY, allowPrivateScores: true, methodologyApproved: true }).performanceScore, 75);
  assert.throws(
    () => mapBenchmarkSubjectScoreRow(row, {
      ownerId: OWNER, studyId: STUDY, allowPrivateScores: true, methodologyApproved: true,
      metricMinimumSampleSize: 15,
    }),
    /benchmark_score_below_privacy_threshold/,
  );
  assert.throws(
    () => mapBenchmarkSubjectScoreRow({ ...row, percentile_rank: 101 }, { ownerId: OWNER, studyId: STUDY, allowPrivateScores: true, methodologyApproved: true }),
    /benchmark_score_percentile_invalid/,
  );
});


test("aggregate and individual score adapters fail closed while methodology is pending", () => {
  assert.throws(
    () => mapBenchmarkAggregateSliceRow(aggregateRow(), { ownerId: OWNER, studyId: STUDY }),
    /benchmark_methodology_not_approved/,
  );
  const scoreRow = {
    id: OBSERVATION, owner_id: OWNER, study_id: STUDY, analysis_run_id: RUN,
    study_subject_id: STUDY_SUBJECT, metric_code: "attendance_rate",
    catalog_version: "benchmark-catalog-v1", metric_definition_version: 1,
    period_start: "2026-01-01", period_end: "2026-12-31",
    dimension_key: '{"country_code":"MA"}', observed_value: "94.5",
    peer_count: 12, percentile_rank: 75, performance_score: 75,
    comparison_median: 90, gap_from_median_pct: 5,
    metric_direction: "higher_is_better", methodology_version: "1.2",
  };
  assert.throws(
    () => mapBenchmarkSubjectScoreRow(scoreRow, { ownerId: OWNER, studyId: STUDY, allowPrivateScores: true }),
    /benchmark_methodology_not_approved/,
  );
});
