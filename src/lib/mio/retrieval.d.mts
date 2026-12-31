export function normalizeMioSearchText(value: string): string;
export function getMioQueryTerms(value: string): string[];
export function rankMioRecords<T extends Record<string, unknown>>(
  records: T[],
  query: string,
  fieldWeights: Record<string, number>,
  limit?: number,
  fallbackLimit?: number
): T[];
