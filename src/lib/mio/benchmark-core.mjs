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

  const validNodes = nodes.filter(node => node && nonEmpty(node.id));
  const byId = new Map(validNodes.map(node => [node.id, node]));
  if (byId.size !== validNodes.length) return false;
  const target = byId.get(studyIndustryId);
  let cursor = byId.get(companyIndustryId);
  if (!target?.active || !cursor?.active) return false;

  const visited = new Set();
  let matchedTarget = false;
  while (cursor) {
    if (visited.has(cursor.id)) return false;
    visited.add(cursor.id);
    if (!cursor.active) return false;
    if (cursor.id === studyIndustryId) matchedTarget = true;
    if (!cursor.parentId) break;
    cursor = byId.get(cursor.parentId);
    if (!cursor) return false;
  }
  return matchedTarget;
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
  const normalizedIds = subjectIds.filter(nonEmpty).map(value => value.trim());
  const distinctSubjectCount = new Set(normalizedIds).size;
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


function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function continuousPercentile(sortedValues, fraction) {
  if (sortedValues.length === 0) return null;
  const position = (sortedValues.length - 1) * fraction;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  if (lowerIndex === upperIndex) return sortedValues[lowerIndex];
  const weight = position - lowerIndex;
  return sortedValues[lowerIndex] * (1 - weight) + sortedValues[upperIndex] * weight;
}

function sampleStandardDeviation(values, mean) {
  if (values.length < 2) return null;
  const squared = values.reduce((sum, value) => sum + ((value - mean) ** 2), 0);
  return Math.sqrt(squared / (values.length - 1));
}

/**
 * Creates privacy-gated aggregate slices from already eligible observations.
 * A subject may contribute only once to a given metric/period/dimension slice.
 * No values are returned for cohorts below the privacy threshold.
 */
export function benchmarkAggregateSlices(observations, studyMinimumCohortSize, metricMinimumSampleSize) {
  if (!Array.isArray(observations)) throw new TypeError("observations must be an array");
  const threshold = getBenchmarkPrivacyThreshold(studyMinimumCohortSize, metricMinimumSampleSize);
  const groups = new Map();

  for (const row of observations) {
    if (!row || !nonEmpty(row.subjectId) || row.subjectId !== row.subjectId.trim()
      || !nonEmpty(row.metricId) || row.metricId !== row.metricId.trim()
      || !isIsoDate(row.periodStart) || !isIsoDate(row.periodEnd)
      || row.periodStart > row.periodEnd || !finiteNumber(row.numericValue)) {
      throw new TypeError("each observation must have a subject, metric, valid period and finite numeric value");
    }
    const keyParts = [
      row.metricId, row.periodStart, row.periodEnd, row.dimensionKey ?? null,
      row.industryId ?? null, row.countryCode ?? null, row.sizeBand ?? null, row.currency ?? null,
    ];
    const key = JSON.stringify(keyParts);
    if (!groups.has(key)) groups.set(key, { keyParts, rows: [], subjects: new Set() });
    const group = groups.get(key);
    if (group.subjects.has(row.subjectId)) {
      throw new RangeError("duplicate_subject_in_aggregate_slice");
    }
    group.subjects.add(row.subjectId);
    group.rows.push(row);
  }

  const slices = [];
  let slicesBelowThreshold = 0;
  for (const group of groups.values()) {
    const cohortSize = group.subjects.size;
    if (cohortSize < threshold) {
      slicesBelowThreshold += 1;
      continue;
    }
    const values = group.rows.map(row => row.numericValue).sort((a, b) => a - b);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const [metricId, periodStart, periodEnd, dimensionKey, industryId, countryCode, sizeBand, currency] = group.keyParts;
    slices.push({
      metricId, periodStart, periodEnd, dimensionKey, industryId, countryCode, sizeBand, currency,
      cohortSize,
      mean,
      median: continuousPercentile(values, 0.5),
      percentile25: continuousPercentile(values, 0.25),
      percentile75: continuousPercentile(values, 0.75),
      percentile90: continuousPercentile(values, 0.9),
      standardDeviation: sampleStandardDeviation(values, mean),
      percentileMethod: "continuous",
      methodologyVersion: "1.3",
    });
  }
  return { privacyThreshold: threshold, slicesWritten: slices.length, slicesBelowThreshold, slices };
}

/**
 * Scores one eligible peer slice using Benchmark scoring methodology 1.2.
 * Percentile rank uses the first rank for ties, matching SQL percent_rank().
 */
export function benchmarkScorePeers(observations, direction, options = {}) {
  if (!Array.isArray(observations) || observations.length === 0) {
    throw new TypeError("observations must be a non-empty array");
  }
  if (!["higher_is_better", "lower_is_better", "target_range"].includes(direction)) {
    throw new TypeError("unsupported metric direction");
  }
  const minimumCohortSize = getBenchmarkPrivacyThreshold(options.minimumCohortSize, options.metricMinimumSampleSize);
  const seen = new Set();
  const rows = observations.map(row => {
    if (!row || !nonEmpty(row.subjectId) || row.subjectId !== row.subjectId.trim()
      || !finiteNumber(row.numericValue)) {
      throw new TypeError("each peer must have a subject and finite numeric value");
    }
    if (seen.has(row.subjectId)) throw new RangeError("duplicate_subject_in_score_slice");
    seen.add(row.subjectId);
    return { subjectId: row.subjectId, numericValue: row.numericValue };
  });
  if (rows.length < minimumCohortSize) {
    return { eligible: false, peerCount: rows.length, privacyThreshold: minimumCohortSize, scores: [] };
  }

  const sorted = [...rows].sort((a, b) => a.numericValue - b.numericValue);
  const median = continuousPercentile(sorted.map(row => row.numericValue), 0.5);
  const targetMin = options.targetMin;
  const targetMax = options.targetMax;
  if (direction === "target_range"
    && (!finiteNumber(targetMin) || !finiteNumber(targetMax) || targetMin > targetMax)) {
    throw new TypeError("target_range requires finite targetMin and targetMax with targetMin <= targetMax");
  }

  const scores = rows.map(row => {
    const firstRank = sorted.findIndex(peer => peer.numericValue === row.numericValue);
    const ascendingPercentile = sorted.length <= 1 ? 0 : firstRank / (sorted.length - 1);
    let performanceScore = null;
    if (direction === "higher_is_better") performanceScore = ascendingPercentile * 100;
    if (direction === "lower_is_better") performanceScore = (1 - ascendingPercentile) * 100;
    if (direction === "target_range") {
      const distance = row.numericValue < targetMin
        ? targetMin - row.numericValue
        : row.numericValue > targetMax ? row.numericValue - targetMax : 0;
      const scale = Math.max(targetMax - targetMin, Math.abs(targetMin), Math.abs(targetMax), 1);
      performanceScore = Math.max(0, 100 - (distance / scale) * 100);
    }
    return {
      subjectId: row.subjectId,
      observedValue: row.numericValue,
      peerCount: rows.length,
      percentileRank: (direction === "lower_is_better" ? 1 - ascendingPercentile : ascendingPercentile) * 100,
      performanceScore,
      comparisonMedian: median,
      gapFromMedianPct: median === 0 ? null : ((row.numericValue - median) / Math.abs(median)) * 100,
      metricDirection: direction,
      methodologyVersion: "1.2",
    };
  });
  return { eligible: true, peerCount: rows.length, privacyThreshold: minimumCohortSize, scores };
}
