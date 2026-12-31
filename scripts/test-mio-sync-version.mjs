import test from "node:test";
import assert from "node:assert/strict";
import { nextMioUpdatedAt } from "../src/lib/mio/sync-version.mjs";

test("next version is strictly newer even when local clock has not advanced", () => {
  const previous = "2026-12-31T12:00:00.000Z";
  assert.equal(nextMioUpdatedAt(previous, Date.parse(previous)), "2026-12-31T12:00:00.001Z");
});

test("next version uses the later of wall clock and previous version", () => {
  const previous = "2026-12-31T12:00:00.000Z";
  assert.equal(nextMioUpdatedAt(previous, Date.parse(previous) + 5000), "2026-12-31T12:00:05.000Z");
});

test("missing or invalid previous version falls back to supplied clock", () => {
  const now = Date.parse("2026-12-31T12:00:00.000Z");
  assert.equal(nextMioUpdatedAt(null, now), "2026-12-31T12:00:00.000Z");
  assert.equal(nextMioUpdatedAt("not-a-date", now), "2026-12-31T12:00:00.000Z");
});

import { mioProjectFingerprint, mioEntryFingerprint } from "../src/lib/mio/sync-version.mjs";

test("project fingerprints are stable and ignore unrelated fields", () => {
  const first = mioProjectFingerprint({ name: "Mio", description: "Core", status: "active", updated_at: "v1" });
  const same = mioProjectFingerprint({ name: "Mio", description: "Core", status: "active", updated_at: "v2" });
  const changed = mioProjectFingerprint({ name: "Mio 2", description: "Core", status: "active" });
  assert.equal(first, same);
  assert.notEqual(first, changed);
});

test("entry fingerprints detect meaningful changes and normalize defaults", () => {
  const first = mioEntryFingerprint({ project_id: "p1", kind: "task", title: "T", content: "C", status: "open", metadata: {} });
  const same = mioEntryFingerprint({ project_id: "p1", kind: "task", title: "T", content: "C", status: "open", priority: 3, metadata: { confidence: "unverified", source: "", verification: "to_check", decisionStatus: null } });
  const changed = mioEntryFingerprint({ project_id: "p1", kind: "task", title: "T", content: "Changed", status: "open", metadata: {} });
  assert.equal(first, same);
  assert.notEqual(first, changed);
});
