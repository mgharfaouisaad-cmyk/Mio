import { benchmarkIndustryScopeMatches, getBenchmarkPrivacyThreshold } from "./benchmark-core.mjs";

const NUMERIC_TYPES = new Set(["numeric", "percentage", "currency", "count", "duration", "score"]);

function validIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validHttpUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "http:" || parsed.protocol === "https:")
      && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

/**
 * Validate a participant submission before persistence. Pending methodology
 * may collect pilot evidence, but it is never treated as aggregation-ready.
 */
export function validateBenchmarkObservationSubmission({
  study,
  participant,
  company,
  metric,
  comparisonRule,
  activityProfile,
  industryNodes,
  submission,
}) {
  const blockers = [];
  if (!study || study.status !== "collecting") blockers.push("study_not_collecting");
  if (!participant || participant.status !== "active") blockers.push("participant_not_active");
  if (participant?.participationConsent !== "accepted") blockers.push("participation_consent_not_accepted");
  if (!company) blockers.push("company_missing");
  if (!metric || metric.active !== true) blockers.push("metric_inactive_or_missing");
  if (metric && !NUMERIC_TYPES.has(metric.valueType)) blockers.push("metric_not_numeric");
  if (metric?.mapped !== true) blockers.push("metric_not_mapped_to_industry");
  if (!comparisonRule) blockers.push("comparison_rule_missing");
  if (!activityProfile) blockers.push("activity_profile_missing");
  if (submission && (typeof submission.numericValue !== "number" || !Number.isFinite(submission.numericValue))) {
    blockers.push("numeric_value_required");
  }
  if ((study?.periodStart && !validIsoDate(study.periodStart))
    || (study?.periodEnd && !validIsoDate(study.periodEnd))
    || (study?.periodStart && study?.periodEnd && study.periodStart > study.periodEnd)) {
    blockers.push("study_period_invalid");
  }
  if (!submission || !validIsoDate(submission.periodStart) || !validIsoDate(submission.periodEnd)) {
    blockers.push("observation_period_invalid");
  } else {
    if (submission.periodStart > submission.periodEnd) blockers.push("observation_period_invalid");
    if (study?.periodStart && submission.periodStart < study.periodStart) blockers.push("observation_starts_before_study");
    if (study?.periodEnd && submission.periodEnd > study.periodEnd) blockers.push("observation_ends_after_study");
  }
  if (submission && (typeof submission.sourceTitle !== "string" || !submission.sourceTitle.trim()
    || submission.sourceTitle.trim().length > 200)) blockers.push("source_title_required");
  if (!submission || !validHttpUrl(submission.sourceUrl)) blockers.push("source_url_must_be_http_or_https");

  if (company && study?.industryId
    && !benchmarkIndustryScopeMatches(company.industryId, study.industryId, industryNodes)) {
    blockers.push("industry_scope_mismatch");
  }
  if (company && study?.countryCode && company.countryCode !== study.countryCode) {
    blockers.push("country_mismatch");
  }
  if (company && activityProfile?.activityId
    && !benchmarkIndustryScopeMatches(company.industryId, activityProfile.activityId, industryNodes)) {
    blockers.push("activity_profile_scope_mismatch");
  }

  const requiredDimensions = [...new Set([
    ...(Array.isArray(comparisonRule?.requiredDimensions) ? comparisonRule.requiredDimensions : []),
    ...(Array.isArray(activityProfile?.requiredDimensions) ? activityProfile.requiredDimensions : []),
  ].filter(value => typeof value === "string"))];
  const suppliedDimensions = submission?.dimensions && typeof submission.dimensions === "object"
    && !Array.isArray(submission.dimensions) ? submission.dimensions : {};
  for (const dimension of requiredDimensions) {
    const value = suppliedDimensions[dimension];
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) {
      blockers.push("dimension_missing:" + dimension);
    } else if (!["string", "number", "boolean"].includes(typeof value)
      || (typeof value === "number" && !Number.isFinite(value))) {
      blockers.push("dimension_value_invalid:" + dimension);
    }
  }
  const unexpectedDimensions = Object.keys(suppliedDimensions).filter(key => !requiredDimensions.includes(key));
  if (unexpectedDimensions.length > 0) blockers.push("unexpected_dimensions:" + unexpectedDimensions.join(","));

  const methodologyPending = comparisonRule?.reviewStatus !== "approved"
    || activityProfile?.comparisonReviewStatus !== "approved";
  const privacyThreshold = getBenchmarkPrivacyThreshold(
    study?.minimumCohortSize ?? 0,
    Math.max(metric?.minimumSampleSize ?? 0, comparisonRule?.minimumSampleSize ?? 0, activityProfile?.minimumSampleSize ?? 0),
  );
  const dimensions = Object.fromEntries(
    Object.entries(suppliedDimensions)
      .filter(([key]) => requiredDimensions.includes(key))
      .map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])
      .sort(([a], [b]) => a.localeCompare(b)),
  );

  return {
    valid: blockers.length === 0,
    blockers,
    normalized: blockers.length === 0 ? {
      numericValue: submission.numericValue,
      periodStart: submission.periodStart,
      periodEnd: submission.periodEnd,
      sourceTitle: submission.sourceTitle.trim(),
      sourceUrl: submission.sourceUrl.trim(),
      dimensions,
      dimensionKey: JSON.stringify(dimensions),
      methodologyPending,
      aggregationConsent: participant.consentToAggregate === true,
      privacyThreshold,
    } : null,
  };
}

/** Validate a human review decision; the caller performs the actual update. */
export function evaluateBenchmarkObservationReview({
  observation,
  decision,
  reviewNote,
  reviewerId,
  studyOwnerId,
  isPlatformAdmin = false,
}) {
  const blockers = [];
  if (!observation) blockers.push("observation_missing");
  if (!reviewerId || (reviewerId !== studyOwnerId && isPlatformAdmin !== true)) {
    blockers.push("reviewer_not_authorized");
  }
  if (observation?.verificationStatus !== "unverified") blockers.push("observation_not_pending_review");
  if (decision !== "verified" && decision !== "rejected") blockers.push("review_decision_invalid");
  if (typeof reviewNote !== "string" || reviewNote.trim().length < 12 || reviewNote.trim().length > 2000) {
    blockers.push("review_note_length_invalid");
  }
  if (decision === "verified") {
    if (!observation?.sourceTitle?.trim()) blockers.push("verified_observation_source_title_required");
    if (!validHttpUrl(observation?.sourceUrl)) blockers.push("verified_observation_source_url_required");
    if (typeof observation?.numericValue !== "number" || !Number.isFinite(observation.numericValue)) {
      blockers.push("verified_observation_numeric_value_required");
    }
    if (!validIsoDate(observation?.periodStart) || !validIsoDate(observation?.periodEnd)
      || observation.periodStart > observation.periodEnd) {
      blockers.push("verified_observation_period_invalid");
    }
  }

  return {
    allowed: blockers.length === 0,
    blockers,
    patch: blockers.length === 0 ? {
      verificationStatus: decision,
      reviewNote: reviewNote.trim(),
      reviewedBy: reviewerId,
      reviewedAtRequired: true,
    } : null,
  };
}
