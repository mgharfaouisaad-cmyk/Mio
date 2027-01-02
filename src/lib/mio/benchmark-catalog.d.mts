import type {
  MioBenchmarkActivityProfile,
  MioBenchmarkIndustryNode,
  MioBenchmarkMetric,
} from "./benchmark-core.mjs";

export type MioBenchmarkCatalogSnapshot = {
  catalogVersion: string;
  capturedAt: string;
  source: string;
  taxonomy: Array<MioBenchmarkIndustryNode & {
    sourceId: string;
    code: string;
    name: string;
    nodeType: string;
    description: string | null;
    localizedNames: Record<string, string> | null;
    metadata: Record<string, unknown> | null;
    sortOrder: number;
    taxonomyVersion: string;
  }>;
  metrics: Array<MioBenchmarkMetric & {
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
  }>;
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
  activityProfiles: Array<MioBenchmarkActivityProfile & {
    activityCode: string;
    activityName: string;
    activityNodeType: string;
    metricCode: string;
    relevance: string;
    requiredForProfile: boolean;
    methodologyNote: string | null;
    requiredDimensions: unknown[] | null;
    comparisonMethodology: string | null;
  }>;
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
  metric: MioBenchmarkCatalogSnapshot["metrics"][number];
  mapping: MioBenchmarkCatalogSnapshot["industryMetricMappings"][number];
  mappedAt: MioBenchmarkCatalogSnapshot["taxonomy"][number];
  activityProfile: MioBenchmarkCatalogSnapshot["activityProfiles"][number] | null;
}>;

export function getBenchmarkActivityProfile(
  catalog: MioBenchmarkCatalogSnapshot,
  industryCodeOrId: string,
  metricCodeOrId: string
): MioBenchmarkCatalogSnapshot["activityProfiles"][number] | null;

export function getBenchmarkCatalogSummary(catalog: MioBenchmarkCatalogSnapshot): {
  taxonomyNodes: number;
  metrics: number;
  categories: Record<string, number>;
  ruleStatuses: Record<string, number>;
  profileStatuses: Record<string, number>;
};
