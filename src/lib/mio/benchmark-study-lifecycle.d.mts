import type { MioBenchmarkIndustryNode } from "./benchmark-core.mjs";

export type MioBenchmarkStudyParticipant = {
  subjectId: string;
  status: "invited" | "active" | "completed" | "withdrawn";
  participationConsent: "pending" | "accepted" | "declined";
  consentToAggregate: boolean;
};

export type MioBenchmarkStudyObservation = {
  subjectId: string;
  metricId: string;
  verificationStatus: "unverified" | "verified" | "rejected";
  numericValue: number | null;
  periodStart: string;
  periodEnd: string;
  companyIndustryId: string | null;
  countryCode: string | null;
  sizeBand: string | null;
  currency: string | null;
  dimensionKey: string | null;
};

export type MioBenchmarkStudyMetric = {
  metricId: string;
  active: boolean;
  mapped: boolean;
  globalRuleApproved: boolean;
  activityProfileApproved: boolean;
  minimumSampleSize: number;
  valueType: string;
};

export function evaluateBenchmarkStudyTransition(input: {
  study: {
    status: "draft" | "collecting" | "analyzing" | "published" | "archived";
    visibility: "private" | "aggregated";
    industryId: string | null;
    countryCode: string | null;
    periodStart: string | null;
    periodEnd: string | null;
    minimumCohortSize: number;
  };
  targetStatus: "collecting" | "analyzing" | "published" | "archived";
  participants?: MioBenchmarkStudyParticipant[];
  observations?: MioBenchmarkStudyObservation[];
  metrics?: MioBenchmarkStudyMetric[];
  industryNodes?: MioBenchmarkIndustryNode[];
  reportReady?: boolean;
  privateReportReady?: boolean;
  publishedAggregateCount?: number;
}): {
  allowed: boolean;
  blockers: string[];
  eligibleCohorts: Array<{ metricId: string; distinctSubjectCount: number; privacyThreshold: number }>;
  counts: Record<string, number | boolean>;
};
