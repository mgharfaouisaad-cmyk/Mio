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


export type MioBenchmarkAggregateObservation = {
  subjectId: string;
  metricId: string;
  periodStart: string;
  periodEnd: string;
  dimensionKey?: string | null;
  industryId?: string | null;
  countryCode?: string | null;
  sizeBand?: string | null;
  currency?: string | null;
  numericValue: number;
};

export function benchmarkAggregateSlices(
  observations: MioBenchmarkAggregateObservation[],
  studyMinimumCohortSize: number | null | undefined,
  metricMinimumSampleSize: number | null | undefined
): {
  privacyThreshold: number;
  slicesWritten: number;
  slicesBelowThreshold: number;
  slices: Array<{
    metricId: string;
    periodStart: string;
    periodEnd: string;
    dimensionKey: string | null;
    industryId: string | null;
    countryCode: string | null;
    sizeBand: string | null;
    currency: string | null;
    cohortSize: number;
    mean: number;
    median: number;
    percentile25: number;
    percentile75: number;
    percentile90: number;
    standardDeviation: number | null;
    percentileMethod: "continuous";
    methodologyVersion: "1.3";
  }>;
};

export function benchmarkScorePeers(
  observations: Array<{ subjectId: string; numericValue: number }>,
  direction: "higher_is_better" | "lower_is_better" | "target_range",
  options?: {
    minimumCohortSize?: number;
    metricMinimumSampleSize?: number;
    targetMin?: number;
    targetMax?: number;
  }
): {
  eligible: boolean;
  peerCount: number;
  privacyThreshold: number;
  scores: Array<{
    subjectId: string;
    observedValue: number;
    peerCount: number;
    percentileRank: number;
    performanceScore: number | null;
    comparisonMedian: number;
    gapFromMedianPct: number | null;
    metricDirection: "higher_is_better" | "lower_is_better" | "target_range";
    methodologyVersion: "1.2";
  }>;
};
