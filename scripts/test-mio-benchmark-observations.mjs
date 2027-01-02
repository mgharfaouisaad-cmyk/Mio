import test from "node:test";
import assert from "node:assert/strict";
import {
  validateBenchmarkObservationSubmission,
  evaluateBenchmarkObservationReview,
} from "../src/lib/mio/benchmark-observations.mjs";

const industryNodes = [
  { id: "sector-a", parentId: null, active: true },
  { id: "subsector-a", parentId: "sector-a", active: true },
  { id: "activity-a", parentId: "subsector-a", active: true },
  { id: "sector-b", parentId: null, active: true },
];

const validInput = {
  study: {
    status: "collecting",
    industryId: "sector-a",
    countryCode: "MA",
    periodStart: "2026-01-01",
    periodEnd: "2026-12-31",
    minimumCohortSize: 5,
  },
  participant: {
    status: "active",
    participationConsent: "accepted",
    consentToAggregate: true,
  },
  company: { industryId: "activity-a", countryCode: "MA" },
  metric: {
    active: true,
    valueType: "percentage",
    mapped: true,
    minimumSampleSize: 5,
  },
  comparisonRule: {
    active: true,
    reviewStatus: "pending_review",
    denominator: null,
    normalizationMethod: "none",
    canonicalUnit: "%",
    requiredDimensions: ["country_code", "industry_activity", "period"],
    methodology: "Methodology pending review.",
    minimumSampleSize: 5,
    periodGranularity: "annual",
  },
  activityProfile: {
    activityId: "subsector-a",
    comparisonReviewStatus: "pending_review",
    denominator: null,
    normalizationMethod: "none",
    canonicalUnit: "%",
    periodGranularity: "annual",
    minimumSampleSize: 5,
    requiredDimensions: ["country_code", "industry_activity", "period"],
  },
  industryNodes,
  submission: {
    numericValue: 93.2,
    periodStart: "2026-01-01",
    periodEnd: "2026-12-31",
    sourceTitle: "Registre annuel de présence",
    sourceUrl: "https://example.org/evidence/attendance",
    dimensions: {
      country_code: "MA",
      industry_activity: "activity-a",
      period: "2026",
    },
  },
};

test("valid pilot observation may be collected while methodology is pending but is flagged", () => {
  const result = validateBenchmarkObservationSubmission(validInput);
  assert.equal(result.valid, true);
  assert.equal(result.normalized.methodologyPending, true);
  assert.equal(result.normalized.aggregationConsent, true);
  assert.equal(result.normalized.privacyThreshold, 10);
  assert.equal(result.normalized.dimensionKey, JSON.stringify({ country_code: "MA", industry_activity: "activity-a", period: "2026" }));
});

test("participation consent is required, aggregation consent remains separate", () => {
  const noParticipation = validateBenchmarkObservationSubmission({
    ...validInput,
    participant: { ...validInput.participant, participationConsent: "pending" },
  });
  assert.equal(noParticipation.valid, false);
  assert.ok(noParticipation.blockers.includes("participation_consent_not_accepted"));

  const noAggregation = validateBenchmarkObservationSubmission({
    ...validInput,
    participant: { ...validInput.participant, consentToAggregate: false },
  });
  assert.equal(noAggregation.valid, true);
  assert.equal(noAggregation.normalized.aggregationConsent, false);
});

test("submission rejects inactive, unmapped, non-numeric or out-of-scope metrics", () => {
  const unmapped = validateBenchmarkObservationSubmission({
    ...validInput,
    metric: { ...validInput.metric, mapped: false },
  });
  assert.ok(unmapped.blockers.includes("metric_not_mapped_to_industry"));

  const inactive = validateBenchmarkObservationSubmission({
    ...validInput,
    metric: { ...validInput.metric, active: false },
  });
  assert.ok(inactive.blockers.includes("metric_inactive_or_missing"));

  const wrongIndustry = validateBenchmarkObservationSubmission({
    ...validInput,
    company: { ...validInput.company, industryId: "sector-b" },
  });
  assert.ok(wrongIndustry.blockers.includes("industry_scope_mismatch"));
});

test("submission validates study state, country, dates, source and dimensions", () => {
  const wrongCountry = validateBenchmarkObservationSubmission({
    ...validInput,
    company: { ...validInput.company, countryCode: "FR" },
  });
  assert.ok(wrongCountry.blockers.includes("country_mismatch"));

  const invalidDate = validateBenchmarkObservationSubmission({
    ...validInput,
    submission: { ...validInput.submission, periodStart: "2026-02-30" },
  });
  assert.ok(invalidDate.blockers.includes("observation_period_invalid"));

  const badSource = validateBenchmarkObservationSubmission({
    ...validInput,
    submission: { ...validInput.submission, sourceUrl: "javascript:alert(1)" },
  });
  assert.ok(badSource.blockers.includes("source_url_must_be_http_or_https"));

  const credentialSource = validateBenchmarkObservationSubmission({
    ...validInput,
    submission: { ...validInput.submission, sourceUrl: "https://user:password@example.org/evidence" },
  });
  assert.ok(credentialSource.blockers.includes("source_url_must_be_http_or_https"));

  const invalidDimension = validateBenchmarkObservationSubmission({
    ...validInput,
    submission: { ...validInput.submission, dimensions: { ...validInput.submission.dimensions, period: { unsafe: true } } },
  });
  assert.ok(invalidDimension.blockers.includes("dimension_value_invalid:period"));

  const missingDimension = validateBenchmarkObservationSubmission({
    ...validInput,
    submission: { ...validInput.submission, dimensions: { country_code: "MA" } },
  });
  assert.ok(missingDimension.blockers.includes("dimension_missing:period"));

  const unexpectedDimension = validateBenchmarkObservationSubmission({
    ...validInput,
    submission: { ...validInput.submission, dimensions: { ...validInput.submission.dimensions, email: "private@example.org" } },
  });
  assert.ok(unexpectedDimension.blockers.some(item => item.startsWith("unexpected_dimensions:")));

  const blankDimension = validateBenchmarkObservationSubmission({
    ...validInput,
    submission: { ...validInput.submission, dimensions: { ...validInput.submission.dimensions, period: "   " } },
  });
  assert.ok(blankDimension.blockers.includes("dimension_missing:period"));

  const invalidStudyPeriod = validateBenchmarkObservationSubmission({
    ...validInput,
    study: { ...validInput.study, periodStart: "2026-02-30" },
  });
  assert.ok(invalidStudyPeriod.blockers.includes("study_period_invalid"));
});

test("submission is blocked outside collection or without an activity profile/rule", () => {
  const wrongState = validateBenchmarkObservationSubmission({
    ...validInput,
    study: { ...validInput.study, status: "draft" },
  });
  assert.ok(wrongState.blockers.includes("study_not_collecting"));

  const missingProfile = validateBenchmarkObservationSubmission({
    ...validInput,
    activityProfile: null,
  });
  assert.ok(missingProfile.blockers.includes("activity_profile_missing"));

  const missingRule = validateBenchmarkObservationSubmission({
    ...validInput,
    comparisonRule: null,
  });
  assert.ok(missingRule.blockers.includes("comparison_rule_missing"));
});

test("verification requires an authorized reviewer, a meaningful note and valid evidence", () => {
  const observation = {
    verificationStatus: "unverified",
    sourceTitle: "Registre annuel de présence",
    sourceUrl: "https://example.org/evidence/attendance",
    numericValue: 93.2,
    periodStart: "2026-01-01",
    periodEnd: "2026-12-31",
  };
  const approved = evaluateBenchmarkObservationReview({
    observation,
    decision: "verified",
    reviewNote: "Source contrôlée et valeur confirmée.",
    reviewerId: "owner-1",
    studyOwnerId: "owner-1",
  });
  assert.equal(approved.allowed, true);
  assert.equal(approved.patch.verificationStatus, "verified");

  const unauthorized = evaluateBenchmarkObservationReview({
    observation,
    decision: "verified",
    reviewNote: "Source contrôlée et valeur confirmée.",
    reviewerId: "other-user",
    studyOwnerId: "owner-1",
  });
  assert.ok(unauthorized.blockers.includes("reviewer_not_authorized"));

  const shortNote = evaluateBenchmarkObservationReview({
    observation,
    decision: "verified",
    reviewNote: "Trop court",
    reviewerId: "owner-1",
    studyOwnerId: "owner-1",
  });
  assert.ok(shortNote.blockers.includes("review_note_length_invalid"));
});

test("rejection may be recorded with a reason; verified observations cannot be re-reviewed", () => {
  const rejected = evaluateBenchmarkObservationReview({
    observation: { verificationStatus: "unverified" },
    decision: "rejected",
    reviewNote: "Preuve non suffisante pour valider la valeur.",
    reviewerId: "owner-1",
    studyOwnerId: "owner-1",
  });
  assert.equal(rejected.allowed, true);
  assert.equal(rejected.patch.verificationStatus, "rejected");

  const repeat = evaluateBenchmarkObservationReview({
    observation: { verificationStatus: "verified" },
    decision: "rejected",
    reviewNote: "Décision revue et documentée.",
    reviewerId: "owner-1",
    studyOwnerId: "owner-1",
  });
  assert.ok(repeat.blockers.includes("observation_not_pending_review"));
});


test("dimension keys are canonical and cannot collide through delimiter characters", () => {
  const first = validateBenchmarkObservationSubmission({
    ...validInput,
    comparisonRule: { ...validInput.comparisonRule, requiredDimensions: ["a"] },
    activityProfile: { ...validInput.activityProfile, requiredDimensions: ["a"] },
    submission: { ...validInput.submission, dimensions: { a: "x|b=y " } },
  });
  const second = validateBenchmarkObservationSubmission({
    ...validInput,
    comparisonRule: { ...validInput.comparisonRule, requiredDimensions: ["a", "b"] },
    activityProfile: { ...validInput.activityProfile, requiredDimensions: ["a", "b"] },
    submission: { ...validInput.submission, dimensions: { a: "x", b: "y" } },
  });
  assert.equal(first.valid, true);
  assert.equal(second.valid, true);
  assert.equal(first.normalized.dimensionKey, JSON.stringify({ a: "x|b=y" }));
  assert.notEqual(first.normalized.dimensionKey, second.normalized.dimensionKey);
});
