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
