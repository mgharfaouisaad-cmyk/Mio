export class BenchmarkPersistenceContractError extends Error {
  code: string;
  constructor(code: string);
}

export type BenchmarkPersistenceRow = Record<string, unknown>;
export type BenchmarkPersistenceScope = {
  ownerId: string;
  studyId: string;
};

export function mapBenchmarkStudyRow(
  row: BenchmarkPersistenceRow,
  scope: { ownerId: string; projectId: string | null }
): Record<string, unknown>;

export function mapBenchmarkSubjectRow(
  row: BenchmarkPersistenceRow,
  scope: { ownerId: string }
): Record<string, unknown>;

export function mapBenchmarkStudySubjectRow(
  row: BenchmarkPersistenceRow,
  scope: BenchmarkPersistenceScope
): Record<string, unknown>;

export function mapBenchmarkObservationRow(
  row: BenchmarkPersistenceRow,
  scope: BenchmarkPersistenceScope
): Record<string, unknown>;

export function mapBenchmarkAnalysisRunRow(
  row: BenchmarkPersistenceRow,
  scope: BenchmarkPersistenceScope
): Record<string, unknown>;

export function mapBenchmarkAggregateSliceRow(
  row: BenchmarkPersistenceRow,
  scope: BenchmarkPersistenceScope & {
    studyMinimumCohortSize?: number;
    metricMinimumSampleSize?: number;
    methodologyApproved?: boolean;
  }
): Record<string, unknown>;

export function mapBenchmarkReportRow(
  row: BenchmarkPersistenceRow,
  scope: BenchmarkPersistenceScope
): Record<string, unknown>;

export function mapBenchmarkPublicationRow(
  row: BenchmarkPersistenceRow,
  scope: BenchmarkPersistenceScope & { methodologyApproved?: boolean }
): Record<string, unknown>;

export function mapBenchmarkSubjectScoreRow(
  row: BenchmarkPersistenceRow,
  scope: BenchmarkPersistenceScope & {
    allowPrivateScores?: boolean;
    methodologyApproved?: boolean;
    studyMinimumCohortSize?: number;
    metricMinimumSampleSize?: number;
  }
): Record<string, unknown>;
