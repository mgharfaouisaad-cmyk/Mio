import test from "node:test";
import assert from "node:assert/strict";
import { evaluateBenchmarkStudyTransition } from "../src/lib/mio/benchmark-study-lifecycle.mjs";

const industryNodes = [
  { id: "sector-a", parentId: null, active: true },
  { id: "subsector-a", parentId: "sector-a", active: true },
  { id: "activity-a", parentId: "subsector-a", active: true },
  { id: "sector-b", parentId: null, active: true },
];

const study = {
  status: "collecting",
  visibility: "aggregated",
  industryId: "sector-a",
  countryCode: "MA",
  periodStart: "2026-01-01",
  periodEnd: "2026-12-31",
  minimumCohortSize: 5,
};

function makeParticipants(count, overrides = {}) {
  return Array.from({ length: count }, (_, index) => ({
    subjectId: "org-" + index,
    status: "active",
    participationConsent: "accepted",
    consentToAggregate: true,
    ...overrides,
  }));
}

function makeObservations(count, overrides = {}) {
  return Array.from({ length: count }, (_, index) => ({
    subjectId: "org-" + index,
    metricId: "metric-a",
    verificationStatus: "verified",
    numericValue: 91 + index / 10,
    periodStart: "2026-01-01",
    periodEnd: "2026-12-31",
    companyIndustryId: "activity-a",
    countryCode: "MA",
    sizeBand: "small",
    currency: "MAD",
    dimensionKey: "education|primary",
    ...overrides,
  }));
}

const metric = {
  metricId: "metric-a",
  active: true,
  mapped: true,
  globalRuleApproved: true,
  activityProfileApproved: true,
  minimumSampleSize: 5,
  valueType: "percentage",
};

test("draft study cannot start collection without an invitation or accepted participant", () => {
  const result = evaluateBenchmarkStudyTransition({
    study: { ...study, status: "draft" },
    targetStatus: "collecting",
  });
  assert.equal(result.allowed, false);
  assert.ok(result.blockers.includes("study_requires_participant"));
});

test("draft study may enter collection after an invitation exists", () => {
  const result = evaluateBenchmarkStudyTransition({
    study: { ...study, status: "draft" },
    targetStatus: "collecting",
    participants: [{
      subjectId: "org-1",
      status: "invited",
      participationConsent: "pending",
      consentToAggregate: false,
    }],
  });
  assert.equal(result.allowed, true);
});

test("aggregated study requires ten distinct consented organizations and approved mapped methodology", () => {
  const result = evaluateBenchmarkStudyTransition({
    study,
    targetStatus: "analyzing",
    participants: makeParticipants(10),
    observations: makeObservations(10),
    metrics: [metric],
    industryNodes,
  });
  assert.equal(result.allowed, true);
  assert.equal(result.eligibleCohorts.length, 1);
  assert.equal(result.eligibleCohorts[0].distinctSubjectCount, 10);
  assert.equal(result.eligibleCohorts[0].privacyThreshold, 10);
});

test("duplicate observations never inflate a cohort below the privacy threshold", () => {
  const participants = makeParticipants(9);
  const observations = [...makeObservations(9), { ...makeObservations(1)[0], subjectId: "org-0" }];
  const result = evaluateBenchmarkStudyTransition({
    study,
    targetStatus: "analyzing",
    participants,
    observations,
    metrics: [metric],
    industryNodes,
  });
  assert.equal(result.allowed, false);
  assert.ok(result.blockers.includes("study_has_no_methodology_approved_privacy_safe_cohort"));
  assert.equal(result.eligibleCohorts.length, 0);
});

test("aggregation consent and participation consent are separate mandatory gates", () => {
  const noAggregationConsent = evaluateBenchmarkStudyTransition({
    study,
    targetStatus: "analyzing",
    participants: makeParticipants(10, { consentToAggregate: false }),
    observations: makeObservations(10),
    metrics: [metric],
    industryNodes,
  });
  assert.equal(noAggregationConsent.allowed, false);
  assert.equal(noAggregationConsent.counts.aggregationConsentedParticipants, 0);

  const noParticipationConsent = evaluateBenchmarkStudyTransition({
    study,
    targetStatus: "analyzing",
    participants: makeParticipants(10, { participationConsent: "pending" }),
    observations: makeObservations(10),
    metrics: [metric],
    industryNodes,
  });
  assert.equal(noParticipationConsent.allowed, false);
  assert.equal(noParticipationConsent.counts.verifiedObservations, 0);
});

test("unverified observations block analysis and rejected observations do not enter cohorts", () => {
  const pending = evaluateBenchmarkStudyTransition({
    study,
    targetStatus: "analyzing",
    participants: makeParticipants(10),
    observations: [...makeObservations(10), { ...makeObservations(1)[0], subjectId: "org-0", verificationStatus: "unverified" }],
    metrics: [metric],
    industryNodes,
  });
  assert.equal(pending.allowed, false);
  assert.ok(pending.blockers.includes("study_has_observations_pending_review"));

  const rejected = evaluateBenchmarkStudyTransition({
    study,
    targetStatus: "analyzing",
    participants: makeParticipants(10),
    observations: [...makeObservations(10), { ...makeObservations(1)[0], subjectId: "org-0", verificationStatus: "rejected" }],
    metrics: [metric],
    industryNodes,
  });
  assert.equal(rejected.allowed, true);
  assert.equal(rejected.counts.rejectedObservations, 1);
});

test("unmapped or unapproved activity metrics cannot enter aggregated cohorts", () => {
  const result = evaluateBenchmarkStudyTransition({
    study,
    targetStatus: "analyzing",
    participants: makeParticipants(10),
    observations: makeObservations(10),
    metrics: [{ ...metric, activityProfileApproved: false }],
    industryNodes,
  });
  assert.equal(result.allowed, false);
  assert.equal(result.eligibleCohorts.length, 0);
});

test("private study requires accepted participation and verified data but not aggregation consent", () => {
  const result = evaluateBenchmarkStudyTransition({
    study: { ...study, visibility: "private" },
    targetStatus: "analyzing",
    participants: makeParticipants(1, { consentToAggregate: false }),
    observations: makeObservations(1),
    metrics: [{ ...metric, mapped: false, globalRuleApproved: false, activityProfileApproved: false }],
    industryNodes,
  });
  assert.equal(result.allowed, true);
  assert.equal(result.eligibleCohorts.length, 0);
});

test("publication requires a ready report and eligible aggregate", () => {
  const base = {
    study: { ...study, status: "analyzing" },
    targetStatus: "published",
    participants: makeParticipants(10),
    observations: makeObservations(10),
    metrics: [metric],
    industryNodes,
  };
  const blocked = evaluateBenchmarkStudyTransition(base);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.blockers.includes("published_aggregate_report_required"));

  const allowed = evaluateBenchmarkStudyTransition({
    ...base,
    reportReady: true,
    publishedAggregateCount: 1,
  });
  assert.equal(allowed.allowed, true);
});

test("private publication requires a private report and archived studies are terminal", () => {
  const privateResult = evaluateBenchmarkStudyTransition({
    study: { ...study, status: "analyzing", visibility: "private" },
    targetStatus: "published",
    participants: makeParticipants(1, { consentToAggregate: false }),
    observations: makeObservations(1),
    industryNodes,
    privateReportReady: true,
  });
  assert.equal(privateResult.allowed, true);

  const privateWithoutEvidence = evaluateBenchmarkStudyTransition({
    study: { ...study, status: "analyzing", visibility: "private" },
    targetStatus: "published",
    privateReportReady: true,
  });
  assert.ok(privateWithoutEvidence.blockers.includes("private_report_requires_verified_observations"));

  const archived = evaluateBenchmarkStudyTransition({
    study: { ...study, status: "archived" },
    targetStatus: "collecting",
  });
  assert.equal(archived.allowed, false);
  assert.ok(archived.blockers.includes("invalid_status_transition"));
});
