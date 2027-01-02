function isArray(value) {
  return Array.isArray(value);
}

function uniqueBy(items, key, label, blockers) {
  const seen = new Set();
  for (const item of items) {
    const value = item?.[key];
    if (typeof value !== "string" || !value) {
      blockers.push(label + "_missing");
      continue;
    }
    if (seen.has(value)) blockers.push(label + "_duplicate:" + value);
    seen.add(value);
  }
  return seen;
}

/** Validate only structural integrity; this never approves a methodology. */
export function validateBenchmarkCatalogSnapshot(catalog) {
  const blockers = [];
  if (!catalog || typeof catalog !== "object") return { valid: false, blockers: ["catalog_missing"] };

  for (const key of ["taxonomy", "metrics", "comparisonRules", "industryMetricMappings", "activityProfiles"]) {
    if (!isArray(catalog[key])) blockers.push(key + "_not_array");
  }
  if (blockers.length) return { valid: false, blockers };

  const taxonomyIds = uniqueBy(catalog.taxonomy, "sourceId", "taxonomy_source_id", blockers);
  uniqueBy(catalog.taxonomy, "code", "taxonomy_code", blockers);
  const metricIds = uniqueBy(catalog.metrics, "sourceId", "metric_source_id", blockers);
  uniqueBy(catalog.metrics, "code", "metric_code", blockers);

  const ruleMetricIds = new Set();
  for (const node of catalog.taxonomy) {
    if (node.parentSourceId && !taxonomyIds.has(node.parentSourceId)) {
      blockers.push("taxonomy_parent_missing:" + node.code);
    }
    if (!["sector", "subsector", "activity", "profession"].includes(node.nodeType)) {
      blockers.push("taxonomy_node_type_invalid:" + node.code);
    }
    if (typeof node.active !== "boolean") blockers.push("taxonomy_active_flag_invalid:" + node.code);

    const ancestry = new Set();
    let cursor = node;
    while (cursor) {
      if (ancestry.has(cursor.sourceId)) {
        blockers.push("taxonomy_cycle:" + node.code);
        break;
      }
      ancestry.add(cursor.sourceId);
      cursor = cursor.parentSourceId ? catalog.taxonomy.find(parent => parent.sourceId === cursor.parentSourceId) : null;
    }
  }
  for (const rule of catalog.comparisonRules) {
    if (!metricIds.has(rule.metricSourceId)) blockers.push("comparison_rule_metric_missing");
    if (ruleMetricIds.has(rule.metricSourceId)) blockers.push("comparison_rule_duplicate:" + rule.metricSourceId);
    ruleMetricIds.add(rule.metricSourceId);
  }
  for (const metricId of metricIds) {
    if (!ruleMetricIds.has(metricId)) blockers.push("comparison_rule_missing:" + metricId);
  }
  for (const mapping of catalog.industryMetricMappings) {
    if (!taxonomyIds.has(mapping.industrySourceId)) blockers.push("mapping_industry_missing");
    if (!metricIds.has(mapping.metricSourceId)) blockers.push("mapping_metric_missing");
  }
  for (const profile of catalog.activityProfiles) {
    if (!taxonomyIds.has(profile.activitySourceId)) blockers.push("activity_profile_industry_missing");
    if (!metricIds.has(profile.metricSourceId)) blockers.push("activity_profile_metric_missing");
    const node = catalog.taxonomy.find(item => item.sourceId === profile.activitySourceId);
    if (node && node.nodeType !== profile.activityNodeType) blockers.push("activity_profile_node_type_mismatch");
  }

  return {
    valid: blockers.length === 0,
    blockers,
    counts: {
      taxonomyNodes: catalog.taxonomy.length,
      metrics: catalog.metrics.length,
      comparisonRules: catalog.comparisonRules.length,
      industryMetricMappings: catalog.industryMetricMappings.length,
      activityProfiles: catalog.activityProfiles.length,
    },
  };
}

/** Return inherited metrics for one taxonomy node, preferring the closest mapping. */
export function getBenchmarkMetricsForIndustry(catalog, industryCodeOrId) {
  if (!catalog || !isArray(catalog.taxonomy) || !isArray(catalog.metrics)
    || !isArray(catalog.industryMetricMappings) || typeof industryCodeOrId !== "string") return [];

  const byId = new Map(catalog.taxonomy.map(node => [node.sourceId, node]));
  const selected = catalog.taxonomy.find(node => node.code === industryCodeOrId || node.sourceId === industryCodeOrId);
  if (!selected?.active) return [];

  const ancestors = [];
  const visited = new Set();
  let cursor = selected;
  while (cursor) {
    if (visited.has(cursor.sourceId) || cursor.active !== true) return [];
    visited.add(cursor.sourceId);
    ancestors.push(cursor);
    cursor = cursor.parentSourceId ? byId.get(cursor.parentSourceId) : null;
  }

  const metricById = new Map(catalog.metrics.map(metric => [metric.sourceId, metric]));
  const seenMetrics = new Set();
  const results = [];
  for (const node of ancestors) {
    for (const mapping of catalog.industryMetricMappings) {
      if (mapping.industrySourceId !== node.sourceId || seenMetrics.has(mapping.metricSourceId)) continue;
      const metric = metricById.get(mapping.metricSourceId);
      if (!metric?.active) continue;
      seenMetrics.add(mapping.metricSourceId);
      const activityProfile = catalog.activityProfiles.find(profile =>
        profile.activitySourceId === selected.sourceId && profile.metricSourceId === metric.sourceId
      ) ?? null;
      results.push({ metric, mapping, mappedAt: node, activityProfile });
    }
  }
  return results.sort((a, b) =>
    String(a.metric.category).localeCompare(String(b.metric.category))
    || String(a.metric.code).localeCompare(String(b.metric.code))
  );
}

export function getBenchmarkActivityProfile(catalog, industryCodeOrId, metricCodeOrId) {
  if (!catalog || !isArray(catalog.taxonomy) || !isArray(catalog.metrics) || !isArray(catalog.activityProfiles)) return null;
  const node = catalog.taxonomy.find(item => item.code === industryCodeOrId || item.sourceId === industryCodeOrId);
  const metric = catalog.metrics.find(item => item.code === metricCodeOrId || item.sourceId === metricCodeOrId);
  if (!node || !metric) return null;
  return catalog.activityProfiles.find(profile =>
    profile.activitySourceId === node.sourceId && profile.metricSourceId === metric.sourceId
  ) ?? null;
}

export function getBenchmarkCatalogSummary(catalog) {
  if (!catalog || !isArray(catalog.taxonomy) || !isArray(catalog.metrics)) {
    return { taxonomyNodes: 0, metrics: 0, categories: {}, ruleStatuses: {}, profileStatuses: {} };
  }
  const countBy = (items, key) => items.reduce((counts, item) => {
    const value = item?.[key] || "unknown";
    counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});
  return {
    taxonomyNodes: catalog.taxonomy.length,
    metrics: catalog.metrics.length,
    categories: countBy(catalog.metrics, "category"),
    ruleStatuses: countBy(catalog.comparisonRules ?? [], "reviewStatus"),
    profileStatuses: countBy(catalog.activityProfiles ?? [], "comparisonReviewStatus"),
  };
}
