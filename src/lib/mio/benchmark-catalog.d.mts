import type { MioBenchmarkMetric } from "./benchmark-core.mjs";

export type MioBenchmarkCatalogNode = {
  sourceId: string;
  code: string;
  name: string;
  parentSourceId: string | null;
  taxonomyVersion: string;
  nodeType: string;
  description: string | null;
  localizedNames: Record<string, string> | null;
  metadata: Record<string, unknown> | null;
  sortOrder: number;
  active: boolean;
};

export type MioBenchmarkCatalogMetric = MioBenchmarkMetric & {
  sourceId: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
  unit: string;
  direction: string;
  targetMin: number | null;
  targetMax: number | null;
  definitionVersion: number;
  metadata: Record<string, unknown> | null;
};

export type MioBenchmarkCatalogActivityProfile = {
  activitySourceId: string;
  activityCode: string;
  activityName: string;
  activityNodeType: string;
  metricSourceId: string;
  metricCode: string;
  relevance: string;
  requiredForProfile: boolean;
  methodologyNote: string | null;
  normalizationMethod: string | null;
  canonicalUnit: string | null;
  denominator: string | null;
  periodGranularity: string | null;
  requiredDimensions: unknown[] | null;
  minimumSampleSize: number;
  comparisonReviewStatus: string;
  comparisonMethodology: string | null;
};

export type MioBenchmarkCatalogSnapshot = {
  catalogVersion: string;
  capturedAt: string;
  source: string;
  taxonomy: MioBenchmarkCatalogNode[];
  metrics: MioBenchmarkCatalogMetric[];
  comparisonRules: Array<{
    metricSourceId: string;
    normalizationMethod: string | null;
    canonicalUnit: string | null;
    denominator: string | null;
    periodGranularity: string | null;
    requiredDimensions: unknown[] | null;
    minimumSampleSize: number;
    reviewStatus: string;
    methodology: string | null;
    definitionVersion: number;
    active: boolean;
  }>;
  industryMetricMappings: Array<{
    industrySourceId: string;
    metricSourceId: string;
    relevance: string;
    requiredForProfile: boolean;
    methodologyNote: string | null;
    definitionVersion: number;
  }>;
  activityProfiles: MioBenchmarkCatalogActivityProfile[];
};

export function validateBenchmarkCatalogSnapshot(catalog: MioBenchmarkCatalogSnapshot): {
  valid: boolean;
  blockers: string[];
  counts?: {
    taxonomyNodes: number;
    metrics: number;
    comparisonRules: number;
    industryMetricMappings: number;
    activityProfiles: number;
  };
};

export function getBenchmarkMetricsForIndustry(
  catalog: MioBenchmarkCatalogSnapshot,
  industryCodeOrId: string
): Array<{
  metric: MioBenchmarkCatalogMetric;
  mapping: MioBenchmarkCatalogSnapshot["industryMetricMappings"][number];
  mappedAt: MioBenchmarkCatalogNode;
  activityProfile: MioBenchmarkCatalogActivityProfile | null;
}>;

export function getBenchmarkActivityProfile(
  catalog: MioBenchmarkCatalogSnapshot,
  industryCodeOrId: string,
  metricCodeOrId: string
): MioBenchmarkCatalogActivityProfile | null;

export function getBenchmarkCatalogSummary(catalog: MioBenchmarkCatalogSnapshot): {
  taxonomyNodes: number;
  metrics: number;
  categories: Record<string, number>;
  ruleStatuses: Record<string, number>;
  profileStatuses: Record<string, number>;
};


export function getBenchmarkCatalogContext(
  catalog: MioBenchmarkCatalogSnapshot,
  query: string,
  metricLimit?: number,
  industryLimit?: number
): {
  catalogVersion: string;
  capturedAt: string;
  summary: {
    taxonomyNodes: number;
    metrics: number;
    categories: Record<string, number>;
    ruleStatuses: Record<string, number>;
    profileStatuses: Record<string, number>;
  };
  relevantIndustries: Array<{ code: string; name: string; nodeType: string }>;
  relevantMetrics: Array<{
    code: string;
    name: string;
    category: string;
    formula: string | null;
    unit: string;
    direction: string;
    comparisonRuleStatus: string;
    activityProfiles: number;
    approvedActivityProfiles: number;
    methodologyReady: boolean;
    cohortVerified: false;
    minimumPrivacyThreshold: number;
  }>;
  scoringEnabledInMio: false;
  limitations: string[];
} | null;
