import type { MioBenchmarkCatalogSnapshot } from "./benchmark-catalog.mjs";

export type MioBenchmarkComparabilityMetric = {
  code: string;
  name: string;
  category: string;
  unit: string;
  direction: string;
  formula: string | null;
  mappedAt: { code: string; name: string; nodeType: string };
  relevance: string;
  requiredForProfile: boolean;
  requiredDimensions: string[];
  missingDimensions: string[];
  comparisonRuleStatus: string;
  activityProfileStatus: string;
  methodologyBlockers: string[];
  privacyThreshold: number;
  readyForComparison: boolean;
  recommendedActions: string[];
};

export function diagnoseBenchmarkComparability(
  catalog: MioBenchmarkCatalogSnapshot,
  industryCode: string,
  availableDimensions?: string[],
  studyMinimumCohortSize?: number
):
  | {
      available: false;
      industryCode: string;
      blockers: string[];
      metrics: [];
      summary: { totalMetrics: 0; readyForComparison: 0; methodologyBlocked: 0; missingDimensions: 0 };
      scoringEnabledInMio: false;
    }
  | {
      available: true;
      industry: { code: string; name: string; nodeType: string };
      availableDimensions: string[];
      metrics: MioBenchmarkComparabilityMetric[];
      summary: {
        totalMetrics: number;
        readyForComparison: number;
        methodologyBlocked: number;
        missingDimensions: number;
      };
      scoringEnabledInMio: false;
      limitations: string[];
    };
