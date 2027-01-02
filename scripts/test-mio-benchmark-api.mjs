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
const page = await readFile(
  new URL("../src/app/mio/benchmark/page.tsx", import.meta.url),
  "utf8",
);
const workspace = await readFile(
  new URL("../src/app/mio/page.tsx", import.meta.url),
  "utf8",
);
const assistRoute = await readFile(
  new URL("../src/app/api/mio/assist/route.ts", import.meta.url),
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

test("Benchmark explorer is reachable from Mio and does not present unapproved scores", () => {
  assert.match(workspace, /href="\/mio\/benchmark"/);
  assert.match(page, /Aucun score n'est calculé dans cette version de Mio/);
  assert.match(page, /methodologyBlockers/);
  assert.match(page, /availableForComparison/);
  assert.doesNotMatch(page, /benchmark_score_study|benchmark_calculate_study|benchmark_generate_report/i);
});

test("Mio assistant receives only the local Benchmark reference context", () => {
  assert.match(assistRoute, /getBenchmarkCatalogContext/);
  assert.match(assistRoute, /benchmark_reference/);
  assert.match(assistRoute, /benchmarkCatalogData/);
  assert.match(assistRoute, /Ne calcule jamais de score/);
  assert.doesNotMatch(assistRoute, /benchmark_score_study|benchmark_calculate_study|benchmark_generate_report/i);
});


test("Benchmark explorer exposes a readiness diagnostic without scoring", () => {
  assert.match(route, /diagnoseBenchmarkComparability/);
  assert.match(route, /dimensionsRaw/);
  assert.match(route, /recommendedActions/);
  assert.match(page, /Dimensions non renseignées/);
  assert.match(page, /Diagnostic :/);
  assert.match(page, /Prête à comparer/);
});
