import { benchmarkIndustryScopeMatches, getBenchmarkPrivacyThreshold } from "./benchmark-core.mjs";

const TRANSITIONS = {
  draft: new Set(["collecting", "archived"]),
  collecting: new Set(["analyzing", "archived"]),
  analyzing: new Set(["published", "archived"]),
  published: new Set(["archived"]),
  archived: new Set(),
};

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isWithinStudyPeriod(observation, study) {
  if (!isIsoDate(observation.periodStart) || !isIsoDate(observation.periodEnd)) return false;
  if (observation.periodStart > observation.periodEnd) return false;
  if (study.periodStart && (!isIsoDate(study.periodStart) || observation.periodStart < study.periodStart)) return false;
  if (study.periodEnd && (!isIsoDate(study.periodEnd) || observation.periodEnd > study.periodEnd)) return false;
  return true;
}

function cohortKey(observation) {
  return JSON.stringify([
    observation.metricId,
    observation.companyIndustryId ?? null,
    observation.countryCode ?? null,
    observation.sizeBand ?? null,
    observation.currency ?? null,
    observation.periodStart,
    observation.periodEnd,
    observation.dimensionKey ?? null,
  ]);
}

/**
 * Evaluate a study transition without mutating state or writing to a database.
 * Aggregated cohorts include only active/completed participants who separately
 * consented to aggregation, verified numeric observations, mapped metrics and
 * approved activity methodology.
 */
export function evaluateBenchmarkStudyTransition({
  study,
  targetStatus,
  participants = [],
  observations = [],
  metrics = [],
  industryNodes = [],
  reportReady = false,
  privateReportReady = false,
  publishedAggregateCount = 0,
}) {
  const blockers = [];
  if (!study || typeof study !== "object") {
    return { allowed: false, blockers: ["study_missing"], eligibleCohorts: [], counts: {} };
  }
  if (!TRANSITIONS[study.status]?.has(targetStatus)) {
    return { allowed: false, blockers: ["invalid_status_transition"], eligibleCohorts: [], counts: {} };
  }
  if (targetStatus === "archived") {
    return { allowed: true, blockers: [], eligibleCohorts: [], counts: { archived: true } };
  }

  const participantBySubject = new Map(participants.map(item => [item.subjectId, item]));
  const metricById = new Map(metrics.map(item => [item.metricId, item]));
  const activeParticipants = participants.filter(item => ["active", "completed"].includes(item.status));
  const participationAccepted = activeParticipants.filter(item => item.participationConsent === "accepted");
  const aggregationConsented = participationAccepted.filter(item => item.consentToAggregate === true);
  const acceptedObservations = observations.filter(item => {
    const participant = participantBySubject.get(item.subjectId);
    return participant && ["active", "completed"].includes(participant.status)
      && participant.participationConsent === "accepted";
  });
  const verified = acceptedObservations.filter(item => item.verificationStatus === "verified");
  const unverified = acceptedObservations.filter(item => item.verificationStatus === "unverified");
  const rejected = acceptedObservations.filter(item => item.verificationStatus === "rejected");

  const cohorts = new Map();
  for (const observation of verified) {
    const participant = participantBySubject.get(observation.subjectId);
    const metric = metricById.get(observation.metricId);
    if (!participant || participant.consentToAggregate !== true) continue;
    if (!metric || metric.active !== true || metric.mapped !== true
      || !["numeric", "percentage", "currency", "count", "duration", "score"].includes(metric.valueType)
      || metric.globalRuleApproved !== true || metric.activityProfileApproved !== true) continue;
    if (typeof observation.numericValue !== "number" || !Number.isFinite(observation.numericValue)) continue;
    if (!isWithinStudyPeriod(observation, study)) continue;
    if (study.industryId && !benchmarkIndustryScopeMatches(observation.companyIndustryId, study.industryId, industryNodes)) continue;
    if (study.countryCode && observation.countryCode !== study.countryCode) continue;

    const key = cohortKey(observation);
    const cohort = cohorts.get(key) ?? {
      metricId: observation.metricId,
      subjectIds: new Set(),
      metricMinimumSampleSize: metric.minimumSampleSize ?? 0,
    };
    cohort.subjectIds.add(observation.subjectId);
    cohorts.set(key, cohort);
  }

  const eligibleCohorts = [];
  for (const cohort of cohorts.values()) {
    const threshold = getBenchmarkPrivacyThreshold(study.minimumCohortSize ?? 0, cohort.metricMinimumSampleSize);
    if (cohort.subjectIds.size >= threshold) {
      eligibleCohorts.push({
        metricId: cohort.metricId,
        distinctSubjectCount: cohort.subjectIds.size,
        privacyThreshold: threshold,
      });
    }
  }

  if (study.status === "draft" && targetStatus === "collecting") {
    const invitedOrActive = participants.filter(item =>
      ["invited", "active", "completed"].includes(item.status)
        && (item.status === "invited" || item.participationConsent === "accepted")
    ).length;
    if (invitedOrActive === 0) blockers.push("study_requires_participant");
  }

  if (study.status === "collecting" && targetStatus === "analyzing") {
    if (verified.length === 0) blockers.push("study_requires_verified_observations");
    if (unverified.length > 0) blockers.push("study_has_observations_pending_review");
    if (study.visibility === "aggregated" && eligibleCohorts.length === 0) {
      blockers.push("study_has_no_methodology_approved_privacy_safe_cohort");
    }
    if (study.visibility !== "aggregated" && study.visibility !== "private") {
      blockers.push("study_visibility_invalid");
    }
  }

  if (study.status === "analyzing" && targetStatus === "published") {
    if (study.visibility === "aggregated") {
      if (eligibleCohorts.length === 0) blockers.push("published_cohort_not_eligible");
      if (!reportReady || publishedAggregateCount < 1) blockers.push("published_aggregate_report_required");
    } else if (study.visibility === "private") {
      if (verified.length === 0) blockers.push("private_report_requires_verified_observations");
      if (!privateReportReady) blockers.push("private_report_required");
    } else {
      blockers.push("study_visibility_invalid");
    }
  }

  return {
    allowed: blockers.length === 0,
    blockers,
    eligibleCohorts,
    counts: {
      participants: participants.length,
      activeOrCompletedParticipants: activeParticipants.length,
      participationAcceptedParticipants: participationAccepted.length,
      aggregationConsentedParticipants: aggregationConsented.length,
      verifiedObservations: verified.length,
      unverifiedObservations: unverified.length,
      rejectedObservations: rejected.length,
      eligibleMetricCohorts: eligibleCohorts.length,
    },
  };
}
