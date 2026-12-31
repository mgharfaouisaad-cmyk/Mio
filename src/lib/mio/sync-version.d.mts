export function nextMioUpdatedAt(previous: string | null, nowMs?: number): string;

export function mioProjectFingerprint(value: { name?: string | null; description?: string | null; status?: string | null }): string;
export function mioEntryFingerprint(value: {
  project_id?: string | null; kind?: string; title?: string; content?: string | null; status?: string;
  priority?: number; metadata?: Record<string, unknown> | null;
}): string;
