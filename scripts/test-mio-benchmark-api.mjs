import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(
  new URL("../src/app/api/mio/benchmark/catalog/route.ts", import.meta.url),
  "utf8",
);
const snapshot = await readFile(
  new URL("../src/lib/mio/benchmark/catalog-v1.json", import.meta.url),
  "utf8",
);

test("Benchmark catalog API requires the authenticated Mio server session", () => {
  assert.match(route, /getSupabaseServerClient/);
  assert.match(route, /supabase\.auth\.getUser\(\)/);
  assert.match(route, /status:\s*401/);
  assert.match(route, /status:\s*503/);
  assert.match(route, /Cache-Control.*private, no-store/);
});

test("Benchmark catalog API never queries the legacy public Benchmark schema", () => {
  assert.doesNotMatch(route, /\bcreateClient\b/);
  assert.doesNotMatch(route, /SUPABASE_SERVICE_ROLE_KEY|service_role/i);
  assert.doesNotMatch(route, /\.from\(["']benchmark_/);
  assert.doesNotMatch(route, /\.rpc\(["']benchmark_/);
  assert.doesNotMatch(route, /benchmark_(?:calculate|score|generate_report|publish)/i);
});

test("Benchmark catalog API exposes only the versioned static reference catalogue", () => {
  assert.match(route, /catalog-v1\.json/);
  assert.match(route, /validateBenchmarkCatalogSnapshot/);
  assert.match(route, /getBenchmarkMetricsForIndustry/);
  assert.match(route, /availableForComparison/);
  assert.doesNotMatch(snapshot, /"ownerId"|"subjectId"|"inviteeEmail"|"participantId"|"observationId"/i);
});

test("Benchmark catalog API bounds and validates industry lookup codes", () => {
  assert.match(route, /\^\[a-z0-9\]\[a-z0-9_-\]\{0,99\}\$/i);
  assert.match(route, /status:\s*400/);
  assert.match(route, /status:\s*404/);
});
