export type MioBenchmarkIndustryNode = {
  id: string;
  parentId: string | null;
  active: boolean;
};

export type MioBenchmarkMetric = {
  active: boolean;
  valueType: string;
};

export type MioBenchmarkComparisonRule = {
  active: boolean;
  reviewStatus: string;
  denominator: string | null;
  normalizationMethod: string | null;
  canonicalUnit: string | null;
  requiredDimensions: unknown[] | null;
  methodology: string | null;
  minimumSampleSize: number;
};

export type MioBenchmarkActivityProfile = {
  activityId: string;
  comparisonReviewStatus: string;
  denominator: string | null;
  normalizationMethod: string | null;
  canonicalUnit: string | null;
  periodGranularity: string | null;
  minimumSampleSize: number;
};

export function benchmarkIndustryScopeMatches(
  companyIndustryId: string | null | undefined,
  studyIndustryId: string | null | undefined,
  nodes: MioBenchmarkIndustryNode[]
): boolean;

export function getBenchmarkPrivacyThreshold(
  studyMinimumCohortSize: number | null | undefined,
  metricMinimumSampleSize: number | null | undefined
): number;

export function evaluateBenchmarkCohortEligibility(
  subjectIds: Array<string | null | undefined>,
  studyMinimumCohortSize: number | null | undefined,
  metricMinimumSampleSize: number | null | undefined
): { eligible: boolean; distinctSubjectCount: number; threshold: number };

export function evaluateBenchmarkMetricMethodology(input: {
  metric: MioBenchmarkMetric | null | undefined;
  comparisonRule: MioBenchmarkComparisonRule | null | undefined;
  activityProfile: MioBenchmarkActivityProfile | null | undefined;
}): { eligible: boolean; blockers: string[] };

export function evaluateBenchmarkObservationEligibility(input: {
  observation: {
    verificationStatus: string;
    numericValue: number | null;
    periodStart: string | null;
    periodEnd: string | null;
  } | null | undefined;
  participant: { status: string; consentToAggregate: boolean } | null | undefined;
  company: { industryId: string; countryCode: string | null } | null | undefined;
  study: {
    industryId: string | null;
    countryCode: string | null;
    periodStart: string | null;
    periodEnd: string | null;
  } | null | undefined;
  metric: MioBenchmarkMetric | null | undefined;
  comparisonRule: MioBenchmarkComparisonRule | null | undefined;
  activityProfile: MioBenchmarkActivityProfile | null | undefined;
  industryNodes: MioBenchmarkIndustryNode[];
}): { eligible: boolean; blockers: string[] };
