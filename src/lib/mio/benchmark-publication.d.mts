export function evaluateBenchmarkPublicationReadiness(input: {
  study: { status: string; visibility: "private" | "aggregated" } | null;
  analysis: { status: string; runId: string | null; inputFingerprint: string | null } | null;
  report: {
    status: "not_started" | "running" | "failed" | "completed" | string;
    runId: string | null;
    artifactId: string | null;
    checksum: string | null;
    inputFingerprint: string | null;
  } | null;
  publication: { status: string; idempotencyKey: string | null; inputFingerprint: string | null } | null;
  idempotencyKey: string | null;
  methodologyApproved: boolean;
  eligibleCohortCount?: number;
  cohortPrivacySafe?: boolean;
  aggregateCount?: number;
  privateReportReady?: boolean;
}): {
  canStartReport: boolean;
  canRetryReport: boolean;
  canPublish: boolean;
  alreadyPublished: boolean;
  idempotentReplay: boolean;
  blockers: string[];
};
