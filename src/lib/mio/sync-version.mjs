/** Produce a strictly newer ISO timestamp for compare-and-swap writes. */
export function nextMioUpdatedAt(previous, nowMs = Date.now()) {
  const parsed = typeof previous === "string" ? Date.parse(previous) : Number.NaN;
  const nextMs = Number.isFinite(parsed) ? Math.max(nowMs, parsed + 1) : nowMs;
  return new Date(nextMs).toISOString();
}
