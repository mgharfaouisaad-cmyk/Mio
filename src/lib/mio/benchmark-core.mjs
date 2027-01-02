const NUMERIC_VALUE_TYPES = new Set([
  "numeric",
  "percentage",
  "currency",
  "count",
  "duration",
  "score",
]);

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validMinimum(value, name) {
  if (value === null || value === undefined) return 0;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(name + " must be a non-negative safe integer");
  }
  return value;
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Returns true when the company's active industry node is the study node
 * itself or a descendant of it. Missing nodes and ancestry cycles fail closed.
 */
export function benchmarkIndustryScopeMatches(companyIndustryId, studyIndustryId, nodes) {
  if (!nonEmpty(companyIndustryId) || !nonEmpty(studyIndustryId) || !Array.isArray(nodes)) return false;

  const byId = new Map(nodes.filter(node => node && nonEmpty(node.id)).map(node => [node.id, node]));
  const target = byId.get(studyIndustryId);
  let cursor = byId.get(companyIndustryId);
  if (!target?.active || !cursor?.active) return false;

  const visited = new Set();
  while (cursor) {
    if (visited.has(cursor.id)) return false;
    visited.add(cursor.id);
    if (!cursor.active) return false;
    if (cursor.id === studyIndustryId) return true;
    if (!cursor.parentId) return false;
    cursor = byId.get(cursor.parentId);
  }
  return false;
}

/**
 * Privacy is never allowed below ten distinct organizations. A study or
 * metric can impose a stricter threshold.
 */
export function getBenchmarkPrivacyThreshold(studyMinimumCohortSize, metricMinimumSampleSize) {
  const studyMinimum = validMinimum(studyMinimumCohortSize, "studyMinimumCohortSize");
  const metricMinimum = validMinimum(metricMinimumSampleSize, "metricMinimumSampleSize");
  return Math.max(10, studyMinimum, metricMinimum);
}

/** Count distinct non-empty subject IDs; duplicate observations never increase cohort size. */
export function evaluateBenchmarkCohortEligibility(subjectIds, studyMinimumCohortSize, metricMinimumSampleSize) {
  if (!Array.isArray(subjectIds)) throw new TypeError("subjectIds must be an array");
  const threshold = getBenchmarkPrivacyThreshold(studyMinimumCohortSize, metricMinimumSampleSize);
  const distinctSubjectCount = new Set(subjectIds.filter(nonEmpty)).size;
  return {
    eligible: distinctSubjectCount >= threshold,
    distinctSubjectCount,
    threshold,
  };
}

/**
 * A metric is not comparable until both the global comparison rule and the
 * activity-specific profile have passed human review and define the required
 * methodology fields. This intentionally fails closed.
 */
export function evaluateBenchmarkMetricMethodology({ metric, comparisonRule, activityProfile }) {
  const blockers = [];

  if (!metric || metric.active !== true) blockers.push("metric_inactive_or_missing");
  if (metric && !NUMERIC_VALUE_TYPES.has(metric.valueType)) blockers.push("metric_value_type_not_comparable");

  if (!comparisonRule || comparisonRule.active !== true) {
    blockers.push("comparison_rule_missing_or_inactive");
  } else {
    if (comparisonRule.reviewStatus !== "approved") blockers.push("methodology_not_approved");
    if (!nonEmpty(comparisonRule.denominator)) blockers.push("denominator_missing");
    if (!nonEmpty(comparisonRule.normalizationMethod) || comparisonRule.normalizationMethod === "none") {
      blockers.push("normalization_not_defined_or_not_justified");
    }
    if (!nonEmpty(comparisonRule.canonicalUnit)) blockers.push("canonical_unit_missing");
    if (!Array.isArray(comparisonRule.requiredDimensions) || comparisonRule.requiredDimensions.length === 0) {
      blockers.push("required_dimensions_missing");
    }
    if (!nonEmpty(comparisonRule.methodology)) blockers.push("methodology_description_missing");
    if (!Number.isSafeInteger(comparisonRule.minimumSampleSize) || comparisonRule.minimumSampleSize < 1) {
      blockers.push("minimum_sample_size_invalid");
    }
  }

  if (!activityProfile) {
    blockers.push("activity_profile_missing");
  } else {
    if (activityProfile.comparisonReviewStatus !== "approved") blockers.push("activity_profile_not_approved");
    if (!nonEmpty(activityProfile.denominator)) blockers.push("activity_profile_denominator_missing");
    if (!nonEmpty(activityProfile.normalizationMethod) || activityProfile.normalizationMethod === "none") {
      blockers.push("activity_profile_normalization_not_defined_or_not_justified");
    }
    if (!nonEmpty(activityProfile.canonicalUnit)) blockers.push("activity_profile_canonical_unit_missing");
    if (!nonEmpty(activityProfile.periodGranularity)) blockers.push("activity_profile_period_granularity_missing");
    if (!Number.isSafeInteger(activityProfile.minimumSampleSize) || activityProfile.minimumSampleSize < 1) {
      blockers.push("activity_profile_minimum_sample_size_invalid");
    }
  }

  return { eligible: blockers.length === 0, blockers };
}

/**
 * Evaluates one observation without reading or mutating any data source.
 * Inputs are normalized domain objects using camelCase fields.
 */
export function evaluateBenchmarkObservationEligibility({
  observation,
  participant,
  company,
  study,
  metric,
  comparisonRule,
  activityProfile,
  industryNodes,
}) {
  const blockers = [];
  if (!observation) blockers.push("observation_missing");
  if (!participant || !["active", "completed"].includes(participant.status)) {
    blockers.push("participant_not_active_or_completed");
  }
  if (participant?.consentToAggregate !== true) blockers.push("aggregation_consent_missing");
  if (observation?.verificationStatus !== "verified") blockers.push("observation_not_verified");
  if (typeof observation?.numericValue !== "number" || !Number.isFinite(observation.numericValue)) {
    blockers.push("numeric_observation_required");
  }
  if (!company) blockers.push("company_missing");
  if (!study) blockers.push("study_missing");

  const methodology = evaluateBenchmarkMetricMethodology({ metric, comparisonRule, activityProfile });
  blockers.push(...methodology.blockers);

  if (company && study) {
    if (study.industryId && !benchmarkIndustryScopeMatches(company.industryId, study.industryId, industryNodes)) {
      blockers.push("industry_scope_mismatch");
    }
    if (study.countryCode && company.countryCode !== study.countryCode) {
      blockers.push("country_mismatch");
    }
    if (!activityProfile?.activityId) {
      blockers.push("activity_profile_scope_missing");
    } else if (!benchmarkIndustryScopeMatches(company.industryId, activityProfile.activityId, industryNodes)) {
      blockers.push("activity_profile_scope_mismatch");
    }
  }

  if (observation) {
    if (!isIsoDate(observation.periodStart) || !isIsoDate(observation.periodEnd)) {
      blockers.push("observation_period_required_or_invalid");
    } else if (observation.periodStart > observation.periodEnd) {
      blockers.push("observation_period_invalid");
    } else if (study) {
      if (study.periodStart && observation.periodStart < study.periodStart) {
        blockers.push("observation_starts_before_study");
      }
      if (study.periodEnd && observation.periodEnd > study.periodEnd) {
        blockers.push("observation_ends_after_study");
      }
    }
  }

  return { eligible: blockers.length === 0, blockers: [...new Set(blockers)] };
}
