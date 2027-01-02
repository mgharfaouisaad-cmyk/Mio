import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  validateBenchmarkCatalogSnapshot,
  getBenchmarkMetricsForIndustry,
  getBenchmarkActivityProfile,
  getBenchmarkCatalogSummary,
  getBenchmarkCatalogContext,
} from "../src/lib/mio/benchmark-catalog.mjs";

const catalog = JSON.parse(await readFile(
  new URL("../src/lib/mio/benchmark/catalog-v1.json", import.meta.url),
  "utf8",
));

test("versioned Benchmark catalog snapshot is structurally complete", () => {
  const result = validateBenchmarkCatalogSnapshot(catalog);
  assert.equal(result.valid, true, result.blockers.join(", "));
  assert.deepEqual(result.counts, {
    taxonomyNodes: 107,
    metrics: 62,
    comparisonRules: 62,
    industryMetricMappings: 59,
    activityProfiles: 119,
  });
});

test("catalog summary preserves category and unapproved-methodology counts", () => {
  const summary = getBenchmarkCatalogSummary(catalog);
  assert.equal(summary.taxonomyNodes, 107);
  assert.equal(summary.metrics, 62);
  assert.deepEqual(summary.categories, {
    customer: 10,
    financial: 15,
    operations: 19,
    people: 1,
    productivity: 5,
    quality: 6,
    risk: 1,
    sustainability: 5,
  });
  assert.deepEqual(summary.ruleStatuses, { pending_review: 62 });
  assert.deepEqual(summary.profileStatuses, { pending_review: 119 });
});

test("industry lookup inherits the nearest mapped ancestor without duplicating metrics", () => {
  const mappedSubsector = catalog.taxonomy.find(node =>
    node.nodeType === "subsector"
    && catalog.industryMetricMappings.some(mapping => mapping.industrySourceId === node.sourceId)
  );
  assert.ok(mappedSubsector);
  const metrics = getBenchmarkMetricsForIndustry(catalog, mappedSubsector.code);
  assert.ok(metrics.length > 0);
  assert.ok(metrics.every(item => item.mappedAt.sourceId === mappedSubsector.sourceId));
  assert.equal(new Set(metrics.map(item => item.metric.sourceId)).size, metrics.length);
});

test("activity lookup inherits a mapped parent and keeps its own methodology profile", () => {
  const activity = catalog.taxonomy.find(node =>
    node.nodeType === "activity" && getBenchmarkMetricsForIndustry(catalog, node.code).length > 0
  );
  assert.ok(activity);
  const inherited = getBenchmarkMetricsForIndustry(catalog, activity.code);
  assert.ok(inherited.length > 0);
  assert.ok(inherited.every(item => item.mappedAt.nodeType === "subsector"));

  const profile = catalog.activityProfiles.find(item => item.activitySourceId === activity.sourceId);
  assert.ok(profile);
  assert.equal(
    getBenchmarkActivityProfile(catalog, activity.code, profile.metricCode)?.activitySourceId,
    activity.sourceId,
  );
});

test("catalog validation detects broken parent and metric references", () => {
  const invalid = structuredClone(catalog);
  invalid.taxonomy[0].parentSourceId = "missing-parent";
  invalid.industryMetricMappings[0].metricSourceId = "missing-metric";
  const result = validateBenchmarkCatalogSnapshot(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.blockers.includes("taxonomy_parent_missing:" + invalid.taxonomy[0].code));
  assert.ok(result.blockers.includes("mapping_metric_missing"));

  const cycle = structuredClone(catalog);
  const first = cycle.taxonomy[0];
  const second = cycle.taxonomy[1];
  first.parentSourceId = second.sourceId;
  second.parentSourceId = first.sourceId;
  const cycleResult = validateBenchmarkCatalogSnapshot(cycle);
  assert.ok(cycleResult.blockers.some(blocker => blocker.startsWith("taxonomy_cycle:")));
});

test("unknown and inactive industry nodes return no inherited metrics", () => {
  assert.deepEqual(getBenchmarkMetricsForIndustry(catalog, "not-a-real-industry"), []);
  const inactive = structuredClone(catalog);
  const mappedNode = inactive.taxonomy.find(node =>
    node.nodeType === "subsector"
    && inactive.industryMetricMappings.some(mapping => mapping.industrySourceId === node.sourceId)
  );
  assert.ok(mappedNode);
  mappedNode.active = false;
  assert.deepEqual(getBenchmarkMetricsForIndustry(inactive, mappedNode.code), []);
});

test("Benchmark assistant context is relevant, bounded and explicit about review limits", () => {
  assert.equal(getBenchmarkCatalogContext(catalog, "bonjour"), null);
  const context = getBenchmarkCatalogContext(catalog, "benchmark éducation taux de présence");
  assert.ok(context);
  assert.equal(context.scoringEnabledInMio, false);
  assert.ok(context.relevantMetrics.some(metric => metric.code === "education_attendance_rate"));
  assert.ok(context.relevantMetrics.every(metric => metric.methodologyReady === false && metric.cohortVerified === false));
  assert.ok(context.limitations.some(item => item.includes("aucun score")));
});

test("explicit Benchmark request receives a small summary even without a matching KPI term", () => {
  const context = getBenchmarkCatalogContext(catalog, "explique Benchmark");
  assert.ok(context);
  assert.ok(context.relevantMetrics.length <= 8);
  assert.ok(context.relevantIndustries.length <= 4);
});


test("catalog validation rejects malformed records and duplicate activity profiles without throwing", () => {
  const malformed = structuredClone(catalog);
  malformed.taxonomy.push(null);
  malformed.metrics.push("not-a-metric");
  malformed.comparisonRules.push(null);
  malformed.industryMetricMappings.push(null);
  malformed.activityProfiles.push(null);
  const malformedResult = validateBenchmarkCatalogSnapshot(malformed);
  assert.equal(malformedResult.valid, false);
  assert.ok(malformedResult.blockers.includes("taxonomy_entry_invalid"));
  assert.ok(malformedResult.blockers.includes("metric_entry_invalid"));
  assert.ok(malformedResult.blockers.includes("comparison_rule_entry_invalid"));
  assert.ok(malformedResult.blockers.includes("mapping_entry_invalid"));
  assert.ok(malformedResult.blockers.includes("activity_profile_entry_invalid"));

  const duplicate = structuredClone(catalog);
  duplicate.activityProfiles.push({ ...duplicate.activityProfiles[0] });
  const duplicateResult = validateBenchmarkCatalogSnapshot(duplicate);
  assert.equal(duplicateResult.valid, false);
  assert.ok(duplicateResult.blockers.some(item => item.startsWith("activity_profile_duplicate:")));
});


test("catalog validation rejects duplicate industry-metric mappings", () => {
  const duplicate = structuredClone(catalog);
  duplicate.industryMetricMappings.push({ ...duplicate.industryMetricMappings[0] });
  const result = validateBenchmarkCatalogSnapshot(duplicate);
  assert.equal(result.valid, false);
  assert.ok(result.blockers.some(item => item.startsWith("industry_metric_mapping_duplicate:")));
});

test("catalog validation rejects invalid metric, rule and profile definitions", () => {
  const invalid = structuredClone(catalog);
  invalid.metrics[0].direction = "random";
  invalid.comparisonRules[0].minimumSampleSize = 0;
  invalid.activityProfiles[0].comparisonReviewStatus = "approved-ish";
  const result = validateBenchmarkCatalogSnapshot(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.blockers.includes("metric_direction_invalid:" + invalid.metrics[0].code));
  assert.ok(result.blockers.includes("comparison_rule_minimum_sample_invalid"));
  assert.ok(result.blockers.includes("activity_profile_review_status_invalid"));
});
