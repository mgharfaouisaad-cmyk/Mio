/** Produce a strictly newer ISO timestamp for compare-and-swap writes. */
export function nextMioUpdatedAt(previous, nowMs = Date.now()) {
  const parsed = typeof previous === "string" ? Date.parse(previous) : Number.NaN;
  const nextMs = Number.isFinite(parsed) ? Math.max(nowMs, parsed + 1) : nowMs;
  return new Date(nextMs).toISOString();
}

/** Stable content fingerprints let autosave skip rows untouched on this device. */
export function mioProjectFingerprint(value) {
  return JSON.stringify([value.name ?? "", value.description ?? "", value.status ?? "active"]);
}

export function mioEntryFingerprint(value) {
  const metadata = value.metadata && typeof value.metadata === "object" ? value.metadata : {};
  return JSON.stringify([
    value.project_id ?? null,
    value.kind ?? "",
    value.title ?? "",
    value.content ?? "",
    value.status ?? "open",
    value.priority ?? 3,
    metadata.confidence ?? "unverified",
    metadata.source ?? "",
    metadata.verification ?? "to_check",
    metadata.decisionStatus ?? null,
  ]);
}
