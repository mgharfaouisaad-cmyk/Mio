import test from "node:test";
import assert from "node:assert/strict";
import {
  benchmarkIndustryScopeMatches,
  getBenchmarkPrivacyThreshold,
  evaluateBenchmarkCohortEligibility,
  evaluateBenchmarkMetricMethodology,
  evaluateBenchmarkObservationEligibility,
} from "../src/lib/mio/benchmark-core.mjs";

const industryNodes = [
  { id: "sector-a", parentId: null, active: true },
  { id: "subsector-a1", parentId: "sector-a", active: true },
  { id: "activity-a1x", parentId: "subsector-a1", active: true },
  { id: "activity-a1y", parentId: "subsector-a1", active: true },
  { id: "sector-b", parentId: null, active: true },
  { id: "inactive-sector", parentId: null, active: false },
  { id: "cycle-a", parentId: "cycle-b", active: true },
  { id: "cycle-b", parentId: "cycle-a", active: true },
];

const metric = { active: true, valueType: "percentage" };
const approvedRule = {
  active: true,
  reviewStatus: "approved",
  denominator: "eligible_students",
  normalizationMethod: "per_eligible_student",
  canonicalUnit: "%",
  requiredDimensions: ["school_level", "academic_year"],
  methodology: "Calculate verified present student-days over expected student-days.",
  minimumSampleSize: 5,
};
const approvedProfile = {
  activityId: "subsector-a1",
  comparisonReviewStatus: "approved",
  denominator: "eligible_students",
  normalizationMethod: "per_eligible_student",
  canonicalUnit: "%",
  periodGranularity: "annual",
  minimumSampleSize: 5,
};
const eligibleInput = {
  observation: {
    verificationStatus: "verified",
    numericValue: 94.5,
    periodStart: "2026-09-01",
    periodEnd: "2027-06-30",
  },
  participant: { status: "active", consentToAggregate: true },
  company: { industryId: "activity-a1x", countryCode: "MA" },
  study: {
    industryId: "sector-a",
    countryCode: "MA",
    periodStart: "2026-09-01",
    periodEnd: "2027-06-30",
  },
  metric,
  comparisonRule: approvedRule,
  activityProfile: approvedProfile,
  industryNodes,
};

test("industry scope accepts the same node and active descendants", () => {
  assert.equal(benchmarkIndustryScopeMatches("sector-a", "sector-a", industryNodes), true);
  assert.equal(benchmarkIndustryScopeMatches("activity-a1x", "sector-a", industryNodes), true);
  assert.equal(benchmarkIndustryScopeMatches("activity-a1x", "subsector-a1", industryNodes), true);
});

test("industry scope rejects siblings, inactive nodes, missing nodes and cycles", () => {
  assert.equal(benchmarkIndustryScopeMatches("activity-a1x", "sector-b", industryNodes), false);
  assert.equal(benchmarkIndustryScopeMatches("inactive-sector", "inactive-sector", industryNodes), false);
  assert.equal(benchmarkIndustryScopeMatches("missing", "sector-a", industryNodes), false);
  assert.equal(benchmarkIndustryScopeMatches("cycle-a", "sector-a", industryNodes), false);
  assert.equal(benchmarkIndustryScopeMatches(null, "sector-a", industryNodes), false);
});

test("privacy threshold is never below ten and honors stricter study or metric minima", () => {
  assert.equal(getBenchmarkPrivacyThreshold(2, 5), 10);
  assert.equal(getBenchmarkPrivacyThreshold(12, 5), 12);
  assert.equal(getBenchmarkPrivacyThreshold(12, 18), 18);
  assert.throws(() => getBenchmarkPrivacyThreshold(-1, 5), RangeError);
  assert.throws(() => getBenchmarkPrivacyThreshold(10.5, 5), RangeError);
});

test("metric methodology fails closed while review or required definitions are missing", () => {
  const pending = evaluateBenchmarkMetricMethodology({
    metric,
    comparisonRule: { ...approvedRule, reviewStatus: "pending_review" },
    activityProfile: { ...approvedProfile, comparisonReviewStatus: "pending_review" },
  });
  assert.equal(pending.eligible, false);
  assert.ok(pending.blockers.includes("methodology_not_approved"));
  assert.ok(pending.blockers.includes("activity_profile_not_approved"));

  const incomplete = evaluateBenchmarkMetricMethodology({
    metric,
    comparisonRule: { ...approvedRule, denominator: null, normalizationMethod: "none" },
    activityProfile: { ...approvedProfile, denominator: null, normalizationMethod: "none" },
  });
  assert.ok(incomplete.blockers.includes("denominator_missing"));
  assert.ok(incomplete.blockers.includes("normalization_not_defined_or_not_justified"));
  assert.ok(incomplete.blockers.includes("activity_profile_denominator_missing"));
});

test("approved metric rule and activity profile pass methodology gate", () => {
  assert.deepEqual(
    evaluateBenchmarkMetricMethodology({ metric, comparisonRule: approvedRule, activityProfile: approvedProfile }),
    { eligible: true, blockers: [] },
  );
});

test("observation eligibility accepts verified consented numeric observations in a descendant activity", () => {
  assert.deepEqual(
    evaluateBenchmarkObservationEligibility(eligibleInput),
    { eligible: true, blockers: [] },
  );
});

test("observation eligibility rejects missing consent, unverified and withdrawn participants", () => {
  const noConsent = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    participant: { status: "active", consentToAggregate: false },
  });
  assert.ok(noConsent.blockers.includes("aggregation_consent_missing"));

  const unverified = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    observation: { ...eligibleInput.observation, verificationStatus: "unverified" },
  });
  assert.ok(unverified.blockers.includes("observation_not_verified"));

  const withdrawn = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    participant: { status: "withdrawn", consentToAggregate: true },
  });
  assert.ok(withdrawn.blockers.includes("participant_not_active_or_completed"));
});

test("observation eligibility rejects country, industry and study-period mismatches", () => {
  const wrongCountry = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    company: { ...eligibleInput.company, countryCode: "FR" },
  });
  assert.ok(wrongCountry.blockers.includes("country_mismatch"));

  const wrongIndustry = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    company: { ...eligibleInput.company, industryId: "sector-b" },
  });
  assert.ok(wrongIndustry.blockers.includes("industry_scope_mismatch"));

  const outsidePeriod = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    observation: { ...eligibleInput.observation, periodStart: "2026-08-01" },
  });
  assert.ok(outsidePeriod.blockers.includes("observation_starts_before_study"));
});

test("observation eligibility rejects non-numeric values and unapproved methodology", () => {
  const nonNumeric = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    observation: { ...eligibleInput.observation, numericValue: Number.NaN },
  });
  assert.ok(nonNumeric.blockers.includes("numeric_observation_required"));

  const pendingRule = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    comparisonRule: { ...approvedRule, reviewStatus: "pending_review" },
  });
  assert.ok(pendingRule.blockers.includes("methodology_not_approved"));
});

test("unscoped studies may compare across industries but still require a matching activity profile", () => {
  const result = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    study: { ...eligibleInput.study, industryId: null },
  });
  assert.equal(result.eligible, true);
  assert.deepEqual(result.blockers, []);
});

test("observation periods are always required and must be valid ISO dates", () => {
  const missingPeriod = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    observation: { ...eligibleInput.observation, periodStart: null },
  });
  assert.ok(missingPeriod.blockers.includes("observation_period_required_or_invalid"));

  const invalidDate = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    observation: { ...eligibleInput.observation, periodStart: "2026-02-30" },
  });
  assert.ok(invalidDate.blockers.includes("observation_period_required_or_invalid"));
});

test("activity-specific methodology cannot be borrowed from an unrelated branch", () => {
  const result = evaluateBenchmarkObservationEligibility({
    ...eligibleInput,
    activityProfile: { ...approvedProfile, activityId: "sector-b" },
  });
  assert.ok(result.blockers.includes("activity_profile_scope_mismatch"));
});

test("cohort privacy threshold counts distinct subjects, not observation rows", () => {
  const nineUnique = Array.from({ length: 9 }, (_, index) => "subject-" + index);
  const below = evaluateBenchmarkCohortEligibility([...nineUnique, "subject-0", "subject-0"], 2, 5);
  assert.deepEqual(below, { eligible: false, distinctSubjectCount: 9, threshold: 10 });

  const tenUnique = [...nineUnique, "subject-9"];
  assert.deepEqual(
    evaluateBenchmarkCohortEligibility(tenUnique, 2, 5),
    { eligible: true, distinctSubjectCount: 10, threshold: 10 },
  );
  assert.deepEqual(
    evaluateBenchmarkCohortEligibility(tenUnique, 12, 5),
    { eligible: false, distinctSubjectCount: 10, threshold: 12 },
  );
});
