import test from "node:test";
import assert from "node:assert/strict";
import { evaluateBenchmarkPublicationReadiness } from "../src/lib/mio/benchmark-publication.mjs";

const base = {
  study: { status: "analyzing", visibility: "aggregated" },
  analysis: { status: "completed", runId: "analysis-1", inputFingerprint: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
  report: { status: "failed", runId: "analysis-1", inputFingerprint: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", artifactId: null, checksum: null },
  publication: { status: "not_published", idempotencyKey: null, inputFingerprint: null },
  idempotencyKey: "publish-request-1",
  methodologyApproved: true,
  eligibleCohortCount: 1,
  cohortPrivacySafe: true,
  aggregateCount: 1,
};

test("failed report generation remains retryable and never publishes the study", () => {
  const result = evaluateBenchmarkPublicationReadiness(base);
  assert.equal(result.canStartReport, true);
  assert.equal(result.canRetryReport, true);
  assert.equal(result.canPublish, false);
  assert.equal(result.alreadyPublished, false);
  assert.deepEqual(result.blockers, []);
});

test("publication is allowed only after a report artifact for the same analysis run exists", () => {
  const result = evaluateBenchmarkPublicationReadiness({
    ...base,
    report: {
      status: "completed",
      runId: "analysis-1",
      inputFingerprint: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      artifactId: "report-1",
      checksum: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    },
  });
  assert.equal(result.canPublish, true);
  assert.equal(result.canRetryReport, false);
  assert.deepEqual(result.blockers, []);
});

test("report from a different analysis run cannot be published", () => {
  const result = evaluateBenchmarkPublicationReadiness({
    ...base,
    report: {
      status: "completed",
      runId: "analysis-old",
      inputFingerprint: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      artifactId: "report-old",
      checksum: "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    },
  });
  assert.equal(result.canPublish, false);
  assert.ok(result.blockers.includes("report_analysis_run_mismatch"));
});

test("aggregated publication requires approved methods, privacy-safe cohorts and aggregate artifacts", () => {
  const pendingMethod = evaluateBenchmarkPublicationReadiness({
    ...base,
    methodologyApproved: false,
  });
  assert.ok(pendingMethod.blockers.includes("methodology_not_approved"));
  assert.equal(pendingMethod.canStartReport, false);

  const unsafeCohort = evaluateBenchmarkPublicationReadiness({
    ...base,
    cohortPrivacySafe: false,
  });
  assert.ok(unsafeCohort.blockers.includes("cohort_privacy_gate_failed"));

  const noAggregate = evaluateBenchmarkPublicationReadiness({
    ...base,
    aggregateCount: 0,
  });
  assert.ok(noAggregate.blockers.includes("aggregate_artifact_required"));

  const noCohort = evaluateBenchmarkPublicationReadiness({
    ...base,
    eligibleCohortCount: 0,
  });
  assert.ok(noCohort.blockers.includes("eligible_cohort_required"));
});

test("report generation already in progress cannot be started twice", () => {
  const result = evaluateBenchmarkPublicationReadiness({
    ...base,
    report: { status: "running", runId: "analysis-1", artifactId: null, checksum: null },
  });
  assert.equal(result.canStartReport, false);
  assert.equal(result.canRetryReport, false);
  assert.ok(result.blockers.includes("report_generation_in_progress"));
});

test("private report can be retried without aggregation consent or aggregate cohort", () => {
  const result = evaluateBenchmarkPublicationReadiness({
    ...base,
    study: { status: "analyzing", visibility: "private" },
    methodologyApproved: false,
    eligibleCohortCount: 0,
    cohortPrivacySafe: false,
    aggregateCount: 0,
    privateReportReady: true,
  });
  assert.equal(result.canRetryReport, true);
  assert.equal(result.canPublish, false);
  assert.deepEqual(result.blockers, []);
});

test("private publication still requires a completed private report", () => {
  const result = evaluateBenchmarkPublicationReadiness({
    ...base,
    study: { status: "analyzing", visibility: "private" },
    report: {
      status: "completed",
      runId: "analysis-1",
      inputFingerprint: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      artifactId: "private-report-1",
      checksum: "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    },
    methodologyApproved: false,
    eligibleCohortCount: 0,
    cohortPrivacySafe: false,
    aggregateCount: 0,
    privateReportReady: true,
  });
  assert.equal(result.canPublish, true);
});

test("published requests are idempotent and cannot republish artifacts", () => {
  const replay = evaluateBenchmarkPublicationReadiness({
    ...base,
    study: { status: "published", visibility: "aggregated" },
    publication: { status: "published", idempotencyKey: "publish-request-1", inputFingerprint: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
  });
  assert.equal(replay.alreadyPublished, true);
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.canPublish, false);

  const differentKey = evaluateBenchmarkPublicationReadiness({
    ...base,
    study: { status: "published", visibility: "aggregated" },
    publication: { status: "published", idempotencyKey: "other-key", inputFingerprint: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
  });
  assert.equal(differentKey.alreadyPublished, true);
  assert.equal(differentKey.idempotentReplay, false);
});

test("missing idempotency key or incomplete analysis blocks report generation", () => {
  const missingKey = evaluateBenchmarkPublicationReadiness({
    ...base,
    idempotencyKey: "",
  });
  assert.ok(missingKey.blockers.includes("idempotency_key_required"));
  assert.equal(missingKey.canStartReport, false);

  const incomplete = evaluateBenchmarkPublicationReadiness({
    ...base,
    analysis: { ...base.analysis, status: "running" },
  });
  assert.ok(incomplete.blockers.includes("analysis_not_completed"));
  assert.equal(incomplete.canStartReport, false);
});

test("completed report must match the analysis input fingerprint", () => {
  const result = evaluateBenchmarkPublicationReadiness({
    ...base,
    report: {
      status: "completed",
      runId: "analysis-1",
      inputFingerprint: "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
      artifactId: "report-stale",
      checksum: "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
    },
  });
  assert.equal(result.canPublish, false);
  assert.ok(result.blockers.includes("report_analysis_fingerprint_mismatch"));
});

test("partial report artifacts must be reconciled before a retry", () => {
  const result = evaluateBenchmarkPublicationReadiness({
    ...base,
    report: {
      status: "failed",
      runId: "analysis-1",
      inputFingerprint: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      artifactId: "partial-report",
      checksum: null,
    },
  });
  assert.equal(result.canRetryReport, false);
  assert.ok(result.blockers.includes("report_partial_artifact_cleanup_required"));
});


test("analysis fingerprint and report checksum must be lowercase SHA-256 hex", () => {
  const badFingerprint = evaluateBenchmarkPublicationReadiness({
    ...base,
    analysis: { ...base.analysis, inputFingerprint: "sha256:not-a-hash" },
  });
  assert.ok(badFingerprint.blockers.includes("analysis_input_fingerprint_missing_or_invalid"));
  assert.equal(badFingerprint.canStartReport, false);

  const badChecksum = evaluateBenchmarkPublicationReadiness({
    ...base,
    report: {
      status: "completed",
      runId: "analysis-1",
      inputFingerprint: base.analysis.inputFingerprint,
      artifactId: "report-1",
      checksum: "sha256:not-a-hash",
    },
  });
  assert.ok(badChecksum.blockers.includes("report_checksum_missing_or_invalid"));
  assert.equal(badChecksum.canPublish, false);
});
