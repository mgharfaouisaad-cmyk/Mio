import type {
  MioBenchmarkIndustryNode,
  MioBenchmarkActivityProfile,
  MioBenchmarkComparisonRule,
  MioBenchmarkMetric,
} from "./benchmark-core.mjs";

export function validateBenchmarkObservationSubmission(input: {
  study: {
    status: string;
    industryId: string | null;
    countryCode: string | null;
    periodStart: string | null;
    periodEnd: string | null;
    minimumCohortSize: number;
  } | null;
  participant: {
    status: string;
    participationConsent: string;
    consentToAggregate: boolean;
  } | null;
  company: { industryId: string; countryCode: string | null } | null;
  metric: (MioBenchmarkMetric & {
    mapped: boolean;
    minimumSampleSize: number;
  }) | null;
  comparisonRule: (MioBenchmarkComparisonRule & { periodGranularity: string | null }) | null;
  activityProfile: (MioBenchmarkActivityProfile & {
    activityId: string;
    requiredDimensions: string[] | null;
  }) | null;
  industryNodes: MioBenchmarkIndustryNode[];
  submission: {
    numericValue: number;
    periodStart: string;
    periodEnd: string;
    sourceTitle: string;
    sourceUrl: string;
    dimensions: Record<string, string | number | boolean | null>;
  } | null;
}): {
  valid: boolean;
  blockers: string[];
  normalized: null | {
    numericValue: number;
    periodStart: string;
    periodEnd: string;
    sourceTitle: string;
    sourceUrl: string;
    dimensions: Record<string, string | number | boolean | null>;
    dimensionKey: string;
    methodologyPending: boolean;
    aggregationConsent: boolean;
    privacyThreshold: number;
  };
};

export function evaluateBenchmarkObservationReview(input: {
  observation: {
    verificationStatus: string;
    sourceTitle: string | null;
    sourceUrl: string | null;
    numericValue: number | null;
    periodStart: string | null;
    periodEnd: string | null;
  } | null;
  decision: "verified" | "rejected";
  reviewNote: string;
  reviewerId: string | null;
  studyOwnerId: string | null;
  isPlatformAdmin?: boolean;
}): {
  allowed: boolean;
  blockers: string[];
  patch: null | {
    verificationStatus: "verified" | "rejected";
    reviewNote: string;
    reviewedBy: string;
    reviewedAtRequired: true;
  };
};
