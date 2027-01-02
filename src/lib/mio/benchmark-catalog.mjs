import { getMioQueryTerms, normalizeMioSearchText } from "./retrieval.mjs";
import { evaluateBenchmarkMetricMethodology, getBenchmarkPrivacyThreshold } from "./benchmark-core.mjs";

function isArray(value) {
  return Array.isArray(value);
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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

  const taxonomyRecords = catalog.taxonomy.filter(isRecord);
  const metricRecords = catalog.metrics.filter(isRecord);
  const ruleRecords = catalog.comparisonRules.filter(isRecord);
  const mappingRecords = catalog.industryMetricMappings.filter(isRecord);
  const profileRecords = catalog.activityProfiles.filter(isRecord);
  if (taxonomyRecords.length !== catalog.taxonomy.length) blockers.push("taxonomy_entry_invalid");
  if (metricRecords.length !== catalog.metrics.length) blockers.push("metric_entry_invalid");
  if (ruleRecords.length !== catalog.comparisonRules.length) blockers.push("comparison_rule_entry_invalid");
  if (mappingRecords.length !== catalog.industryMetricMappings.length) blockers.push("mapping_entry_invalid");
  if (profileRecords.length !== catalog.activityProfiles.length) blockers.push("activity_profile_entry_invalid");

  const taxonomyIds = uniqueBy(taxonomyRecords, "sourceId", "taxonomy_source_id", blockers);
  uniqueBy(taxonomyRecords, "code", "taxonomy_code", blockers);
  const metricIds = uniqueBy(metricRecords, "sourceId", "metric_source_id", blockers);
  uniqueBy(metricRecords, "code", "metric_code", blockers);

  const ruleMetricIds = new Set();
  const allowedValueTypes = new Set(["numeric", "percentage", "currency", "count", "duration", "score", "text", "boolean"]);
  const allowedDirections = new Set(["higher_is_better", "lower_is_better", "target_range", "informational"]);
  for (const node of taxonomyRecords) {
    if (!nonEmpty(node.sourceId) || !nonEmpty(node.code) || !nonEmpty(node.name)) {
      blockers.push("taxonomy_identity_invalid");
    }
    if (node.parentSourceId === node.sourceId) blockers.push("taxonomy_self_parent:" + node.code);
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
      cursor = cursor.parentSourceId ? taxonomyRecords.find(parent => parent.sourceId === cursor.parentSourceId) : null;
    }
  }
  for (const metric of metricRecords) {
    if (!nonEmpty(metric.name) || !nonEmpty(metric.category) || !nonEmpty(metric.unit)) {
      blockers.push("metric_definition_incomplete:" + metric.code);
    }
    if (metric.active !== true && metric.active !== false) blockers.push("metric_active_flag_invalid:" + metric.code);
    if (!allowedValueTypes.has(metric.valueType)) blockers.push("metric_value_type_invalid:" + metric.code);
    if (!allowedDirections.has(metric.direction)) blockers.push("metric_direction_invalid:" + metric.code);
    if (!Number.isSafeInteger(metric.definitionVersion) || metric.definitionVersion < 1) {
      blockers.push("metric_definition_version_invalid:" + metric.code);
    }
  }
  for (const rule of ruleRecords) {
    if (!metricIds.has(rule.metricSourceId)) blockers.push("comparison_rule_metric_missing");
    if (ruleMetricIds.has(rule.metricSourceId)) blockers.push("comparison_rule_duplicate:" + rule.metricSourceId);
    ruleMetricIds.add(rule.metricSourceId);
    if (rule.active !== true && rule.active !== false) blockers.push("comparison_rule_active_flag_invalid");
    if (!["approved", "pending_review", "blocked", "rejected"].includes(rule.reviewStatus)) {
      blockers.push("comparison_rule_review_status_invalid");
    }
    if (!Number.isSafeInteger(rule.minimumSampleSize) || rule.minimumSampleSize < 1) {
      blockers.push("comparison_rule_minimum_sample_invalid");
    }
    if (!Number.isSafeInteger(rule.definitionVersion) || rule.definitionVersion < 1) {
      blockers.push("comparison_rule_definition_version_invalid");
    }
  }
  for (const metricId of metricIds) {
    if (!ruleMetricIds.has(metricId)) blockers.push("comparison_rule_missing:" + metricId);
  }
  const mappingPairs = new Set();
  for (const mapping of mappingRecords) {
    if (!taxonomyIds.has(mapping.industrySourceId)) blockers.push("mapping_industry_missing");
    if (!metricIds.has(mapping.metricSourceId)) blockers.push("mapping_metric_missing");
    const pair = JSON.stringify([mapping.industrySourceId, mapping.metricSourceId]);
    if (mappingPairs.has(pair)) blockers.push("industry_metric_mapping_duplicate:" + pair);
    mappingPairs.add(pair);
    if (!["core", "important", "optional"].includes(mapping.relevance)) blockers.push("mapping_relevance_invalid");
    if (typeof mapping.requiredForProfile !== "boolean") blockers.push("mapping_required_flag_invalid");
    if (!Number.isSafeInteger(mapping.definitionVersion) || mapping.definitionVersion < 1) {
      blockers.push("mapping_definition_version_invalid");
    }
  }
  const profilePairs = new Set();
  for (const profile of profileRecords) {
    if (!taxonomyIds.has(profile.activitySourceId)) blockers.push("activity_profile_industry_missing");
    if (!metricIds.has(profile.metricSourceId)) blockers.push("activity_profile_metric_missing");
    const pair = JSON.stringify([profile.activitySourceId, profile.metricSourceId]);
    if (profilePairs.has(pair)) blockers.push("activity_profile_duplicate:" + pair);
    profilePairs.add(pair);
    const node = taxonomyRecords.find(item => item.sourceId === profile.activitySourceId);
    if (node && node.nodeType !== profile.activityNodeType) blockers.push("activity_profile_node_type_mismatch");
    if (!["activity", "subsector", "sector", "profession"].includes(profile.activityNodeType)) {
      blockers.push("activity_profile_node_type_invalid");
    }
    if (!["approved", "pending_review", "blocked", "rejected"].includes(profile.comparisonReviewStatus)) {
      blockers.push("activity_profile_review_status_invalid");
    }
    if (!Number.isSafeInteger(profile.minimumSampleSize) || profile.minimumSampleSize < 1) {
      blockers.push("activity_profile_minimum_sample_invalid");
    }
    if (typeof profile.requiredForProfile !== "boolean") blockers.push("activity_profile_required_flag_invalid");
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


/**
 * Build a small, query-relevant reference context for Mio. It contains only
 * public catalogue definitions and review states, never participant or company data.
 */
export function getBenchmarkCatalogContext(catalog, query, metricLimit = 8, industryLimit = 4) {
  if (!catalog || !isArray(catalog.metrics) || !isArray(catalog.taxonomy)) return null;
  const normalizedQuery = normalizeMioSearchText(query);
  const terms = getMioQueryTerms(query);
  const explicitIntent = /benchmark|compar|kpi|indicateur|metrique|secteur|industrie|performance|score/.test(normalizedQuery);
  if (!explicitIntent && terms.length === 0) return null;

  const scoreText = value => {
    const normalized = normalizeMioSearchText(value ?? "");
    return terms.reduce((score, term) => score + (normalized.includes(term) ? 1 : 0), 0);
  };

  const rankedMetrics = catalog.metrics.map(metric => {
    const rule = catalog.comparisonRules?.find(item => item.metricSourceId === metric.sourceId) ?? null;
    const profiles = (catalog.activityProfiles ?? []).filter(item => item.metricSourceId === metric.sourceId);
    const eligibleProfiles = profiles.filter(profile => evaluateBenchmarkMetricMethodology({
      metric,
      comparisonRule: rule,
      activityProfile: {
        activityId: profile.activitySourceId,
        comparisonReviewStatus: profile.comparisonReviewStatus,
        denominator: profile.denominator,
        normalizationMethod: profile.normalizationMethod,
        canonicalUnit: profile.canonicalUnit,
        periodGranularity: profile.periodGranularity,
        minimumSampleSize: profile.minimumSampleSize,
      },
    }).eligible);
    const score = scoreText([
      metric.code, metric.name, metric.category, metric.description, metric.unit,
      metric.metadata?.formula,
    ].join(" "));
    return {
      metric,
      rule,
      profiles,
      eligibleProfiles,
      score,
    };
  }).sort((a, b) => b.score - a.score || a.metric.code.localeCompare(b.metric.code));

  const rankedIndustries = catalog.taxonomy.map(node => ({
    node,
    score: scoreText([node.code, node.name, node.description, node.localizedNames ? JSON.stringify(node.localizedNames) : ""].join(" ")),
  })).sort((a, b) => b.score - a.score || a.node.code.localeCompare(b.node.code));

  const hasRelevantMatch = rankedMetrics.some(item => item.score > 0) || rankedIndustries.some(item => item.score > 0);
  if (!explicitIntent && !hasRelevantMatch) return null;

  const selectedMetrics = rankedMetrics.filter(item => item.score > 0).slice(0, Math.max(0, metricLimit));
  if (explicitIntent && selectedMetrics.length === 0) selectedMetrics.push(...rankedMetrics.slice(0, Math.max(0, Math.min(6, metricLimit))));
  const selectedIndustries = rankedIndustries.filter(item => item.score > 0).slice(0, Math.max(0, industryLimit));
  if (explicitIntent && selectedIndustries.length === 0) {
    selectedIndustries.push(...rankedIndustries.filter(item => item.node.nodeType === "sector").slice(0, Math.max(0, Math.min(3, industryLimit))));
  }

  const summary = getBenchmarkCatalogSummary(catalog);
  return {
    catalogVersion: catalog.catalogVersion,
    capturedAt: catalog.capturedAt,
    summary: {
      taxonomyNodes: summary.taxonomyNodes,
      metrics: summary.metrics,
      categories: summary.categories,
      ruleStatuses: summary.ruleStatuses,
      profileStatuses: summary.profileStatuses,
    },
    relevantIndustries: selectedIndustries.map(({ node }) => ({
      code: node.code,
      name: node.name,
      nodeType: node.nodeType,
    })),
    relevantMetrics: selectedMetrics.map(({ metric, rule, profiles, eligibleProfiles }) => ({
      code: metric.code,
      name: metric.name,
      category: metric.category,
      formula: typeof metric.metadata?.formula === "string" ? metric.metadata.formula : null,
      unit: metric.unit,
      direction: metric.direction,
      comparisonRuleStatus: rule?.reviewStatus ?? "missing_rule",
      activityProfiles: profiles.length,
      approvedActivityProfiles: eligibleProfiles.length,
      methodologyReady: eligibleProfiles.length > 0,
      cohortVerified: false,
      minimumPrivacyThreshold: getBenchmarkPrivacyThreshold(
        0,
        Math.max(rule?.minimumSampleSize ?? 0, ...profiles.map(profile => profile.minimumSampleSize ?? 0)),
      ),
    })),
    scoringEnabledInMio: false,
    limitations: [
      "Référentiel statique versionné ; aucune donnée d'entreprise ou observation réelle.",
      "Les règles et profils non approuvés ne peuvent pas servir à une comparaison publiée.",
      "Mio ne calcule aucun score ni percentile dans cette version.",
    ],
  };
}
