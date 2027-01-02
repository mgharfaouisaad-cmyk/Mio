const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const STUDY_STATUSES = new Set(["draft", "collecting", "analyzing", "published", "archived"]);
const PARTICIPATION_STATUSES = new Set(["invited", "active", "completed", "withdrawn"]);
const CONSENT_STATUSES = new Set(["pending", "accepted", "declined", "withdrawn"]);
const OBSERVATION_STATUSES = new Set(["unverified", "verified", "rejected"]);
const RUN_STATUSES = new Set(["queued", "running", "completed", "failed"]);
const REPORT_STATUSES = new Set(["not_started", "running", "failed", "completed"]);
const PUBLICATION_STATUSES = new Set(["pending", "running", "failed", "published"]);

export class BenchmarkPersistenceContractError extends Error {
  constructor(code) {
    super(code);
    this.name = "BenchmarkPersistenceContractError";
    this.code = code;
  }
}

function fail(code) {
  throw new BenchmarkPersistenceContractError(code);
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function requiredString(value, code) {
  if (typeof value !== "string" || value.trim().length === 0) fail(code);
  return value;
}

function nullableString(value, code) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") fail(code);
  return value;
}

function uuid(value, code) {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) fail(code);
  return value;
}

function finiteNumber(value, code) {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim() !== ""
      ? Number(value)
      : Number.NaN;
  if (!Number.isFinite(parsed)) fail(code);
  return parsed;
}

function safeInteger(value, code, minimum = 0) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum) fail(code);
  return parsed;
}

function isoDate(value, code) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(code);
  const parsed = new Date(value + "T00:00:00.000Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) fail(code);
  return value;
}

function enumValue(value, allowed, code) {
  if (typeof value !== "string" || !allowed.has(value)) fail(code);
  return value;
}

function ownerScope(row, expectedOwnerId, expectedStudyId = undefined) {
  if (!isRecord(row)) fail("benchmark_row_invalid");
  const ownerId = uuid(expectedOwnerId, "benchmark_expected_owner_invalid");
  if (row.owner_id !== ownerId) fail("benchmark_owner_scope_mismatch");
  if (expectedStudyId !== undefined) {
    const studyId = uuid(expectedStudyId, "benchmark_expected_study_invalid");
    if (row.study_id !== studyId) fail("benchmark_study_scope_mismatch");
  }
  return ownerId;
}

function validFingerprint(value, code) {
  if (typeof value !== "string" || !SHA256_PATTERN.test(value)) fail(code);
  return value;
}

function validCohortFingerprint(value, code) {
  if (typeof value !== "string" || !/^[0-9a-f]{32}$/.test(value)) fail(code);
  return value;
}

function objectValue(value, code) {
  if (!isRecord(value)) fail(code);
  return value;
}

function validUrl(value, code) {
  const raw = requiredString(value, code);
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    fail(code);
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) fail(code);
  return parsed.toString();
}

function validTimestamp(value, code, nullable = true) {
  if (value === null || value === undefined) {
    if (nullable) return null;
    fail(code);
  }
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) fail(code);
  return value;
}

/** Maps one owner/project-scoped study row into a strict domain object. */
export function mapBenchmarkStudyRow(row, context) {
  if (!isRecord(context) || !Object.prototype.hasOwnProperty.call(context, "projectId")) {
    fail("benchmark_expected_project_scope_missing");
  }
  const { ownerId, projectId } = context;
  const expectedOwnerId = ownerScope(row, ownerId);
  const expectedProjectId = projectId === null ? null : uuid(projectId, "benchmark_expected_project_invalid");
  if (row.project_id !== expectedProjectId) fail("benchmark_project_scope_mismatch");
  const id = uuid(row.id, "benchmark_study_id_invalid");
  const periodStart = row.period_start === null ? null : isoDate(row.period_start, "benchmark_study_period_invalid");
  const periodEnd = row.period_end === null ? null : isoDate(row.period_end, "benchmark_study_period_invalid");
  if (periodStart && periodEnd && periodStart > periodEnd) fail("benchmark_study_period_invalid");
  return {
    id,
    ownerId: expectedOwnerId,
    projectId: expectedProjectId,
    name: requiredString(row.name, "benchmark_study_name_invalid"),
    description: typeof row.description === "string" ? row.description : "",
    catalogVersion: requiredString(row.catalog_version, "benchmark_catalog_version_missing"),
    industryCode: nullableString(row.industry_code, "benchmark_industry_code_invalid"),
    countryCode: nullableString(row.country_code, "benchmark_country_code_invalid"),
    visibility: enumValue(row.visibility, new Set(["private", "aggregated"]), "benchmark_visibility_invalid"),
    status: enumValue(row.status, STUDY_STATUSES, "benchmark_study_status_invalid"),
    periodStart,
    periodEnd,
    minimumCohortSize: safeInteger(row.minimum_cohort_size, "benchmark_cohort_threshold_invalid", 10),
    createdAt: validTimestamp(row.created_at, "benchmark_created_at_invalid", false),
    updatedAt: validTimestamp(row.updated_at, "benchmark_updated_at_invalid", false),
  };
}

export function mapBenchmarkSubjectRow(row, { ownerId }) {
  const expectedOwnerId = ownerScope(row, ownerId);
  return {
    id: uuid(row.id, "benchmark_subject_id_invalid"),
    ownerId: expectedOwnerId,
    name: requiredString(row.name, "benchmark_subject_name_invalid"),
    industryCode: nullableString(row.industry_code, "benchmark_industry_code_invalid"),
    countryCode: nullableString(row.country_code, "benchmark_country_code_invalid"),
    sizeBand: nullableString(row.size_band, "benchmark_size_band_invalid"),
    currency: nullableString(row.currency, "benchmark_currency_invalid"),
    createdAt: validTimestamp(row.created_at, "benchmark_created_at_invalid", false),
    updatedAt: validTimestamp(row.updated_at, "benchmark_updated_at_invalid", false),
  };
}

export function mapBenchmarkStudySubjectRow(row, { ownerId, studyId }) {
  const expectedOwnerId = ownerScope(row, ownerId, studyId);
  const consentStatus = enumValue(row.participation_consent_status, CONSENT_STATUSES, "benchmark_consent_status_invalid");
  const participationStatus = enumValue(row.participation_status, PARTICIPATION_STATUSES, "benchmark_participation_status_invalid");
  const consentToAggregate = row.consent_to_aggregate === true;
  if (row.consent_to_aggregate !== true && row.consent_to_aggregate !== false) fail("benchmark_aggregation_consent_invalid");
  if (consentToAggregate && consentStatus !== "accepted") fail("benchmark_aggregation_consent_without_participation_consent");
  if (["active", "completed"].includes(participationStatus) && consentStatus !== "accepted") {
    fail("benchmark_active_participant_without_consent");
  }
  if (participationStatus === "withdrawn" && consentStatus !== "withdrawn") {
    fail("benchmark_withdrawal_status_mismatch");
  }
  if (consentStatus === "accepted" && !nonEmpty(row.consent_version)) fail("benchmark_consent_version_missing");
  return {
    id: uuid(row.id, "benchmark_study_subject_id_invalid"),
    ownerId: expectedOwnerId,
    studyId: uuid(row.study_id, "benchmark_study_id_invalid"),
    subjectId: uuid(row.subject_id, "benchmark_subject_id_invalid"),
    participationStatus,
    participationConsentStatus: consentStatus,
    consentToAggregate,
    consentVersion: nullableString(row.consent_version, "benchmark_consent_version_invalid"),
    invitedAt: validTimestamp(row.invited_at, "benchmark_invited_at_invalid"),
    acceptedAt: validTimestamp(row.accepted_at, "benchmark_accepted_at_invalid"),
    withdrawnAt: validTimestamp(row.withdrawn_at, "benchmark_withdrawn_at_invalid"),
  };
}

export function mapBenchmarkObservationRow(row, { ownerId, studyId }) {
  const expectedOwnerId = ownerScope(row, ownerId, studyId);
  const verificationStatus = enumValue(row.verification_status, OBSERVATION_STATUSES, "benchmark_observation_status_invalid");
  const periodStart = isoDate(row.period_start, "benchmark_observation_period_invalid");
  const periodEnd = isoDate(row.period_end, "benchmark_observation_period_invalid");
  if (periodStart > periodEnd) fail("benchmark_observation_period_invalid");
  const reviewedAt = validTimestamp(row.reviewed_at, "benchmark_reviewed_at_invalid");
  const reviewedBy = row.reviewed_by === null ? null : uuid(row.reviewed_by, "benchmark_reviewer_id_invalid");
  const reviewNote = nullableString(row.review_note, "benchmark_review_note_invalid");
  if (verificationStatus === "unverified" && (reviewedAt !== null || reviewedBy !== null || reviewNote !== null)) {
    fail("benchmark_unverified_observation_has_review");
  }
  if (verificationStatus !== "unverified" && (!reviewedAt || !reviewedBy || !reviewNote
    || reviewNote.trim().length < 12 || reviewNote.trim().length > 2000)) {
    fail("benchmark_final_observation_review_incomplete");
  }
  return {
    id: uuid(row.id, "benchmark_observation_id_invalid"),
    ownerId: expectedOwnerId,
    studyId: uuid(row.study_id, "benchmark_study_id_invalid"),
    studySubjectId: uuid(row.study_subject_id, "benchmark_study_subject_id_invalid"),
    requestId: row.request_id === null || row.request_id === undefined
      ? null
      : uuid(row.request_id, "benchmark_observation_request_id_invalid"),
    metricCode: requiredString(row.metric_code, "benchmark_metric_code_invalid"),
    catalogVersion: requiredString(row.catalog_version, "benchmark_catalog_version_missing"),
    metricDefinitionVersion: safeInteger(row.metric_definition_version, "benchmark_metric_definition_version_invalid", 1),
    numericValue: finiteNumber(row.numeric_value, "benchmark_observation_value_invalid"),
    periodStart,
    periodEnd,
    dimensions: objectValue(row.dimensions, "benchmark_observation_dimensions_invalid"),
    dimensionKey: requiredString(row.dimension_key, "benchmark_dimension_key_invalid"),
    sourceTitle: requiredString(row.source_title, "benchmark_source_title_invalid"),
    sourceUrl: validUrl(row.source_url, "benchmark_source_url_invalid"),
    verificationStatus,
    reviewNote,
    reviewedBy,
    reviewedAt,
    createdAt: validTimestamp(row.created_at, "benchmark_created_at_invalid", false),
    updatedAt: validTimestamp(row.updated_at, "benchmark_updated_at_invalid", false),
  };
}

export function mapBenchmarkAnalysisRunRow(row, { ownerId, studyId }) {
  const expectedOwnerId = ownerScope(row, ownerId, studyId);
  const status = enumValue(row.status, RUN_STATUSES, "benchmark_analysis_status_invalid");
  const completedAt = validTimestamp(row.completed_at, "benchmark_analysis_completed_at_invalid");
  if (status === "completed" && !completedAt) fail("benchmark_completed_run_missing_timestamp");
  return {
    id: uuid(row.id, "benchmark_analysis_id_invalid"),
    ownerId: expectedOwnerId,
    studyId: uuid(row.study_id, "benchmark_study_id_invalid"),
    runId: uuid(row.run_id, "benchmark_run_id_invalid"),
    inputFingerprint: validFingerprint(row.input_fingerprint, "benchmark_input_fingerprint_invalid"),
    status,
    methodologyVersions: objectValue(row.methodology_versions, "benchmark_methodology_versions_invalid"),
    summary: objectValue(row.summary, "benchmark_analysis_summary_invalid"),
    startedAt: validTimestamp(row.started_at, "benchmark_analysis_started_at_invalid"),
    completedAt,
    createdAt: validTimestamp(row.created_at, "benchmark_created_at_invalid", false),
  };
}

export function mapBenchmarkAggregateSliceRow(row, {
  ownerId,
  studyId,
  studyMinimumCohortSize = 10,
  metricMinimumSampleSize = 10,
  methodologyApproved = false,
}) {
  const expectedOwnerId = ownerScope(row, ownerId, studyId);
  if (methodologyApproved !== true) fail("benchmark_methodology_not_approved");
  const cohortSize = safeInteger(row.cohort_size, "benchmark_aggregate_cohort_invalid", 10);
  const studyMinimum = safeInteger(studyMinimumCohortSize, "benchmark_study_cohort_threshold_invalid", 10);
  const metricMinimum = safeInteger(metricMinimumSampleSize, "benchmark_metric_cohort_threshold_invalid", 10);
  const threshold = Math.max(10, studyMinimum, metricMinimum);
  if (cohortSize < threshold) fail("benchmark_aggregate_below_privacy_threshold");
  const periodStart = isoDate(row.period_start, "benchmark_aggregate_period_invalid");
  const periodEnd = isoDate(row.period_end, "benchmark_aggregate_period_invalid");
  if (periodStart > periodEnd) fail("benchmark_aggregate_period_invalid");
  const percentile25 = finiteNumber(row.percentile_25, "benchmark_aggregate_value_invalid");
  const median = finiteNumber(row.median_value, "benchmark_aggregate_value_invalid");
  const percentile75 = finiteNumber(row.percentile_75, "benchmark_aggregate_value_invalid");
  const percentile90 = finiteNumber(row.percentile_90, "benchmark_aggregate_value_invalid");
  if (!(percentile25 <= median && median <= percentile75 && percentile75 <= percentile90)) {
    fail("benchmark_aggregate_percentile_order_invalid");
  }
  const standardDeviation = row.standard_deviation === null
    ? null
    : finiteNumber(row.standard_deviation, "benchmark_aggregate_stddev_invalid");
  if (standardDeviation !== null && standardDeviation < 0) fail("benchmark_aggregate_stddev_invalid");
  const status = enumValue(row.status, new Set(["draft", "published"]), "benchmark_aggregate_status_invalid");
  const publishedAt = validTimestamp(row.published_at, "benchmark_aggregate_published_at_invalid");
  if ((status === "published") !== (publishedAt !== null)) fail("benchmark_aggregate_publication_state_invalid");
  return {
    id: uuid(row.id, "benchmark_aggregate_id_invalid"),
    ownerId: expectedOwnerId,
    studyId: uuid(row.study_id, "benchmark_study_id_invalid"),
    analysisRunId: uuid(row.analysis_run_id, "benchmark_analysis_id_invalid"),
    metricCode: requiredString(row.metric_code, "benchmark_metric_code_invalid"),
    catalogVersion: requiredString(row.catalog_version, "benchmark_catalog_version_missing"),
    metricDefinitionVersion: safeInteger(row.metric_definition_version, "benchmark_metric_definition_version_invalid", 1),
    periodStart,
    periodEnd,
    dimensionKey: requiredString(row.dimension_key, "benchmark_dimension_key_invalid"),
    industryCode: nullableString(row.industry_code, "benchmark_industry_code_invalid"),
    countryCode: nullableString(row.country_code, "benchmark_country_code_invalid"),
    sizeBand: nullableString(row.size_band, "benchmark_size_band_invalid"),
    currency: nullableString(row.currency, "benchmark_currency_invalid"),
    cohortSize,
    cohortFingerprint: validCohortFingerprint(row.cohort_fingerprint, "benchmark_aggregate_cohort_fingerprint_invalid"),
    mean: finiteNumber(row.mean_value, "benchmark_aggregate_value_invalid"),
    median,
    percentile25,
    percentile75,
    percentile90,
    standardDeviation,
    methodologyVersion: requiredString(row.methodology_version, "benchmark_methodology_version_missing"),
    status,
    publishedAt,
  };
}

export function mapBenchmarkReportRow(row, { ownerId, studyId }) {
  const expectedOwnerId = ownerScope(row, ownerId, studyId);
  const status = enumValue(row.status, REPORT_STATUSES, "benchmark_report_status_invalid");
  const inputFingerprint = validFingerprint(row.input_fingerprint, "benchmark_report_fingerprint_invalid");
  const storagePath = nullableString(row.storage_path, "benchmark_report_path_invalid");
  const analysisRunId = uuid(row.analysis_run_id, "benchmark_analysis_id_invalid");
  const checksum = row.checksum === null ? null : validFingerprint(row.checksum, "benchmark_report_checksum_invalid");
  if (storagePath !== null) {
    const segments = storagePath.split("/");
    if (segments.length !== 4 || segments[0] !== expectedOwnerId || segments[1] !== studyId
      || segments[2] !== analysisRunId || segments.some(segment => !segment || segment === "." || segment === "..")) {
      fail("benchmark_report_storage_path_scope_mismatch");
    }
  }
  if (status === "completed" && (!storagePath || !storagePath.trim() || !checksum)) fail("benchmark_completed_report_incomplete");
  return {
    id: uuid(row.id, "benchmark_report_id_invalid"),
    ownerId: expectedOwnerId,
    studyId: uuid(row.study_id, "benchmark_study_id_invalid"),
    analysisRunId,
    inputFingerprint,
    status,
    storagePath,
    checksum,
    errorCode: nullableString(row.error_code, "benchmark_report_error_code_invalid"),
    createdAt: validTimestamp(row.created_at, "benchmark_created_at_invalid", false),
    updatedAt: validTimestamp(row.updated_at, "benchmark_updated_at_invalid", false),
  };
}

export function mapBenchmarkPublicationRow(row, { ownerId, studyId, methodologyApproved = false }) {
  const expectedOwnerId = ownerScope(row, ownerId, studyId);
  const status = enumValue(row.status, PUBLICATION_STATUSES, "benchmark_publication_status_invalid");
  const publishedAt = validTimestamp(row.published_at, "benchmark_publication_timestamp_invalid");
  if (status === "published" && methodologyApproved !== true) fail("benchmark_methodology_not_approved");
  if (status === "published" && (!publishedAt || !row.report_id)) fail("benchmark_publication_incomplete");
  return {
    id: uuid(row.id, "benchmark_publication_id_invalid"),
    ownerId: expectedOwnerId,
    studyId: uuid(row.study_id, "benchmark_study_id_invalid"),
    analysisRunId: uuid(row.analysis_run_id, "benchmark_analysis_id_invalid"),
    reportId: row.report_id === null ? null : uuid(row.report_id, "benchmark_report_id_invalid"),
    inputFingerprint: validFingerprint(row.input_fingerprint, "benchmark_publication_fingerprint_invalid"),
    idempotencyKeyHash: validFingerprint(row.idempotency_key_hash, "benchmark_idempotency_hash_invalid"),
    status,
    publishedAt,
  };
}

export function mapBenchmarkSubjectScoreRow(row, {
  ownerId,
  studyId,
  allowPrivateScores = false,
  methodologyApproved = false,
  studyMinimumCohortSize = 10,
  metricMinimumSampleSize = 10,
}) {
  if (allowPrivateScores !== true) fail("benchmark_individual_score_view_not_allowed");
  if (methodologyApproved !== true) fail("benchmark_methodology_not_approved");
  const expectedOwnerId = ownerScope(row, ownerId, studyId);
  const peerCount = safeInteger(row.peer_count, "benchmark_score_peer_count_invalid", 10);
  const studyMinimum = safeInteger(studyMinimumCohortSize, "benchmark_study_cohort_threshold_invalid", 10);
  const metricMinimum = safeInteger(metricMinimumSampleSize, "benchmark_metric_cohort_threshold_invalid", 10);
  if (peerCount < Math.max(10, studyMinimum, metricMinimum)) fail("benchmark_score_below_privacy_threshold");
  const periodStart = isoDate(row.period_start, "benchmark_score_period_invalid");
  const periodEnd = isoDate(row.period_end, "benchmark_score_period_invalid");
  if (periodStart > periodEnd) fail("benchmark_score_period_invalid");
  const percentileRank = finiteNumber(row.percentile_rank, "benchmark_score_percentile_invalid");
  if (percentileRank < 0 || percentileRank > 100) fail("benchmark_score_percentile_invalid");
  const performanceScore = row.performance_score === null
    ? null
    : finiteNumber(row.performance_score, "benchmark_score_invalid");
  if (performanceScore !== null && (performanceScore < 0 || performanceScore > 100)) fail("benchmark_score_invalid");
  return {
    id: uuid(row.id, "benchmark_score_id_invalid"),
    ownerId: expectedOwnerId,
    studyId: uuid(row.study_id, "benchmark_study_id_invalid"),
    analysisRunId: uuid(row.analysis_run_id, "benchmark_analysis_id_invalid"),
    studySubjectId: uuid(row.study_subject_id, "benchmark_study_subject_id_invalid"),
    metricCode: requiredString(row.metric_code, "benchmark_metric_code_invalid"),
    catalogVersion: requiredString(row.catalog_version, "benchmark_catalog_version_missing"),
    metricDefinitionVersion: safeInteger(row.metric_definition_version, "benchmark_metric_definition_version_invalid", 1),
    periodStart,
    periodEnd,
    dimensionKey: requiredString(row.dimension_key, "benchmark_dimension_key_invalid"),
    observedValue: finiteNumber(row.observed_value, "benchmark_score_value_invalid"),
    peerCount,
    percentileRank,
    performanceScore,
    comparisonMedian: finiteNumber(row.comparison_median, "benchmark_score_median_invalid"),
    gapFromMedianPct: row.gap_from_median_pct === null ? null : finiteNumber(row.gap_from_median_pct, "benchmark_score_gap_invalid"),
    metricDirection: enumValue(row.metric_direction, new Set(["higher_is_better", "lower_is_better", "target_range"]), "benchmark_metric_direction_invalid"),
    methodologyVersion: requiredString(row.methodology_version, "benchmark_methodology_version_missing"),
  };
}
