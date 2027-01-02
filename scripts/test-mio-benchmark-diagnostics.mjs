import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { diagnoseBenchmarkComparability } from "../src/lib/mio/benchmark-diagnostics.mjs";
import { getBenchmarkMetricsForIndustry } from "../src/lib/mio/benchmark-catalog.mjs";

const catalog = JSON.parse(await readFile(
  new URL("../src/lib/mio/benchmark/catalog-v1.json", import.meta.url),
  "utf8",
));

test("real catalogue diagnostic explains pending methodology and missing dimensions", () => {
  const diagnostic = diagnoseBenchmarkComparability(catalog, "activity_auto_parts");
  assert.equal(diagnostic.available, true);
  assert.ok(diagnostic.metrics.length > 0);
  assert.equal(diagnostic.summary.definitionReady, 0);
  assert.equal(diagnostic.summary.methodologyBlocked, diagnostic.metrics.length);
  assert.ok(diagnostic.summary.missingDimensions > 0);
  assert.equal(diagnostic.scoringEnabledInMio, false);
  assert.ok(diagnostic.limitations.some(item => item.includes("aucune cohorte réelle")));
  assert.ok(diagnostic.metrics.every(metric => metric.privacyThreshold >= 10));
  assert.ok(diagnostic.metrics.some(metric => metric.methodologyBlockers.includes("denominator_missing")));
  assert.ok(diagnostic.metrics.some(metric => metric.recommendedActions.some(action => action.includes("dénominateur"))));
});

test("providing dimensions does not bypass pending methodology approval", () => {
  const first = getBenchmarkMetricsForIndustry(catalog, "activity_auto_parts")[0];
  const rule = catalog.comparisonRules.find(item => item.metricSourceId === first.metric.sourceId);
  const diagnostic = diagnoseBenchmarkComparability(
    catalog,
    "activity_auto_parts",
    rule.requiredDimensions,
    15,
  );
  assert.equal(diagnostic.summary.missingDimensions, 0);
  assert.equal(diagnostic.summary.definitionReady, 0);
  assert.ok(diagnostic.metrics.every(metric => metric.privacyThreshold >= 15));
});

test("approved methodology and supplied dimensions can pass readiness without computing a score", () => {
  const synthetic = structuredClone(catalog);
  const activity = synthetic.taxonomy.find(node =>
    node.nodeType === "activity"
    && synthetic.activityProfiles.some(profile => profile.activitySourceId === node.sourceId)
  );
  assert.ok(activity);
  const mapped = getBenchmarkMetricsForIndustry(synthetic, activity.code);
  const selected = mapped.find(item =>
    synthetic.activityProfiles.some(profile =>
      profile.activitySourceId === activity.sourceId && profile.metricSourceId === item.metric.sourceId
    )
  );
  assert.ok(selected);

  const rule = synthetic.comparisonRules.find(item => item.metricSourceId === selected.metric.sourceId);
  const profile = synthetic.activityProfiles.find(item =>
    item.activitySourceId === activity.sourceId && item.metricSourceId === selected.metric.sourceId
  );
  rule.reviewStatus = "approved";
  rule.denominator = "eligible_units";
  rule.normalizationMethod = "per_eligible_unit";
  rule.canonicalUnit = selected.metric.unit;
  rule.methodology = "Approved synthetic test methodology.";
  profile.comparisonReviewStatus = "approved";
  profile.denominator = "eligible_units";
  profile.normalizationMethod = "per_eligible_unit";
  profile.canonicalUnit = selected.metric.unit;

  const diagnostic = diagnoseBenchmarkComparability(
    synthetic,
    activity.code,
    rule.requiredDimensions,
    12,
  );
  const result = diagnostic.metrics.find(metric => metric.code === selected.metric.code);
  assert.ok(result);
  assert.equal(result.definitionReady, true);
  assert.equal(result.privacyThreshold, 12);
  assert.equal(diagnostic.scoringEnabledInMio, false);
});

test("unknown taxonomy code returns a bounded not-available diagnostic", () => {
  const result = diagnoseBenchmarkComparability(catalog, "unknown-industry");
  assert.deepEqual(result, {
    available: false,
    industryCode: "unknown-industry",
    blockers: ["industry_not_found"],
    metrics: [],
    summary: { totalMetrics: 0, definitionReady: 0, methodologyBlocked: 0, missingDimensions: 0 },
    scoringEnabledInMio: false,
  });
});


test("diagnostic unions global and activity dimensions without dropping profile requirements", () => {
  const synthetic = structuredClone(catalog);
  const activity = synthetic.taxonomy.find(node =>
    node.nodeType === "activity"
    && synthetic.activityProfiles.some(profile => profile.activitySourceId === node.sourceId)
  );
  assert.ok(activity);
  const mapped = getBenchmarkMetricsForIndustry(synthetic, activity.code);
  const selected = mapped.find(item =>
    synthetic.activityProfiles.some(profile =>
      profile.activitySourceId === activity.sourceId && profile.metricSourceId === item.metric.sourceId
    )
  );
  assert.ok(selected);
  const rule = synthetic.comparisonRules.find(item => item.metricSourceId === selected.metric.sourceId);
  const profile = synthetic.activityProfiles.find(item =>
    item.activitySourceId === activity.sourceId && item.metricSourceId === selected.metric.sourceId
  );
  rule.requiredDimensions = [];
  profile.requiredDimensions = ["pilot_dimension"];

  const missing = diagnoseBenchmarkComparability(synthetic, activity.code, []);
  const missingMetric = missing.metrics.find(item => item.code === selected.metric.code);
  assert.deepEqual(missingMetric.requiredDimensions, ["pilot_dimension"]);
  assert.deepEqual(missingMetric.missingDimensions, ["pilot_dimension"]);

  const supplied = diagnoseBenchmarkComparability(synthetic, activity.code, ["pilot_dimension"]);
  const suppliedMetric = supplied.metrics.find(item => item.code === selected.metric.code);
  assert.deepEqual(suppliedMetric.missingDimensions, []);
});
