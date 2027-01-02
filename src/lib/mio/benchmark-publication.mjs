function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isSha256(value) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/**
 * Evaluate report retry and publication gates. A report failure never marks
 * the study published, so report generation can be retried for the same run.
 */
export function evaluateBenchmarkPublicationReadiness({
  study,
  analysis,
  report,
  publication,
  idempotencyKey,
  methodologyApproved,
  eligibleCohortCount = 0,
  cohortPrivacySafe = false,
  aggregateCount = 0,
  privateReportReady = false,
}) {
  const blockers = [];
  const alreadyPublished = study?.status === "published" || publication?.status === "published";
  const idempotentReplay = alreadyPublished
    && nonEmpty(idempotencyKey)
    && idempotencyKey === publication?.idempotencyKey
    && publication?.inputFingerprint === analysis?.inputFingerprint;

  if (alreadyPublished) {
    return {
      canStartReport: false,
      canRetryReport: false,
      canPublish: false,
      alreadyPublished: true,
      idempotentReplay,
      blockers: [],
    };
  }

  if (!study || study.status !== "analyzing") blockers.push("study_not_analyzing");
  if (study?.visibility !== "aggregated" && study?.visibility !== "private") blockers.push("study_visibility_invalid");
  if (!analysis || analysis.status !== "completed") blockers.push("analysis_not_completed");
  if (!nonEmpty(analysis?.runId)) blockers.push("analysis_run_id_missing");
  if (!isSha256(analysis?.inputFingerprint)) blockers.push("analysis_input_fingerprint_missing_or_invalid");
  if (!nonEmpty(idempotencyKey)) blockers.push("idempotency_key_required");

  if (study?.visibility === "aggregated") {
    if (methodologyApproved !== true) blockers.push("methodology_not_approved");
    if (eligibleCohortCount < 1) blockers.push("eligible_cohort_required");
    if (cohortPrivacySafe !== true) blockers.push("cohort_privacy_gate_failed");
    if (aggregateCount < 1) blockers.push("aggregate_artifact_required");
  } else if (study?.visibility === "private" && privateReportReady !== true) {
    blockers.push("private_report_not_ready");
  }

  const reportStatus = report?.status ?? "not_started";
  const reportRunMatches = report?.runId === analysis?.runId;
  const reportFingerprintMatches = report?.inputFingerprint === analysis?.inputFingerprint;
  const reportCompleted = reportStatus === "completed"
    && reportRunMatches
    && reportFingerprintMatches
    && nonEmpty(report?.artifactId)
    && isSha256(report?.checksum);

  if (report?.runId && !reportRunMatches) blockers.push("report_analysis_run_mismatch");
  if (report?.inputFingerprint && !reportFingerprintMatches) blockers.push("report_analysis_fingerprint_mismatch");
  if (reportStatus === "completed" && !reportFingerprintMatches) blockers.push("report_analysis_fingerprint_missing_or_mismatch");
  if (reportStatus === "completed" && !nonEmpty(report?.artifactId)) blockers.push("report_artifact_missing");
  if (reportStatus === "completed" && !isSha256(report?.checksum)) blockers.push("report_checksum_missing_or_invalid");
  if ((reportStatus === "failed" || reportStatus === "not_started")
    && (nonEmpty(report?.artifactId) || nonEmpty(report?.checksum))) {
    blockers.push("report_partial_artifact_cleanup_required");
  }
  if (reportStatus === "running") blockers.push("report_generation_in_progress");
  if (reportStatus !== "completed" && reportStatus !== "failed" && reportStatus !== "not_started" && reportStatus !== "running") {
    blockers.push("report_status_invalid");
  }

  const baseReady = blockers.length === 0;
  const canStartReport = baseReady && ["not_started", "failed"].includes(reportStatus)
    && (!report?.runId || reportRunMatches);
  const canRetryReport = canStartReport && reportStatus === "failed";
  const canPublish = baseReady && reportCompleted && reportStatus === "completed";

  if (reportStatus === "failed" && !canRetryReport) blockers.push("report_retry_blocked");

  return {
    canStartReport,
    canRetryReport,
    canPublish,
    alreadyPublished: false,
    idempotentReplay: false,
    blockers,
  };
}
