import { evaluateBenchmarkMetricMethodology, getBenchmarkPrivacyThreshold } from "./benchmark-core.mjs";
import { getBenchmarkActivityProfile, getBenchmarkMetricsForIndustry } from "./benchmark-catalog.mjs";

/**
 * Explain what is needed before an industry metric can be compared.
 * This is a readiness diagnostic only: it never computes scores or aggregates.
 */
export function diagnoseBenchmarkComparability(catalog, industryCode, availableDimensions = [], studyMinimumCohortSize = 10) {
  if (!Array.isArray(availableDimensions)) throw new TypeError("availableDimensions must be an array");
  const industry = catalog?.taxonomy?.find(node => node.code === industryCode && node.active);
  if (!industry) {
    return {
      available: false,
      industryCode,
      blockers: ["industry_not_found"],
      metrics: [],
      summary: { totalMetrics: 0, definitionReady: 0, methodologyBlocked: 0, missingDimensions: 0 },
      scoringEnabledInMio: false,
    };
  }

  const available = new Set(availableDimensions.filter(value => typeof value === "string" && value.trim()).map(value => value.trim()));
  const entries = getBenchmarkMetricsForIndustry(catalog, industryCode);
  const metrics = entries.map(({ metric, mapping, mappedAt }) => {
    const comparisonRule = catalog.comparisonRules.find(rule => rule.metricSourceId === metric.sourceId) ?? null;
    const storedProfile = getBenchmarkActivityProfile(catalog, industryCode, metric.sourceId);
    const activityProfile = storedProfile ? {
      activityId: storedProfile.activitySourceId,
      comparisonReviewStatus: storedProfile.comparisonReviewStatus,
      denominator: storedProfile.denominator,
      normalizationMethod: storedProfile.normalizationMethod,
      canonicalUnit: storedProfile.canonicalUnit,
      periodGranularity: storedProfile.periodGranularity,
      minimumSampleSize: storedProfile.minimumSampleSize,
    } : null;
    const methodology = evaluateBenchmarkMetricMethodology({ metric, comparisonRule, activityProfile });
    const requiredDimensions = Array.isArray(comparisonRule?.requiredDimensions)
      ? comparisonRule.requiredDimensions.filter(value => typeof value === "string")
      : Array.isArray(storedProfile?.requiredDimensions)
        ? storedProfile.requiredDimensions.filter(value => typeof value === "string")
        : [];
    const missingDimensions = requiredDimensions.filter(dimension => !available.has(dimension));
    const privacyThreshold = getBenchmarkPrivacyThreshold(
      studyMinimumCohortSize,
      Math.max(comparisonRule?.minimumSampleSize ?? 0, storedProfile?.minimumSampleSize ?? 0),
    );
    const recommendedActions = [];
    if (methodology.blockers.includes("methodology_not_approved")
      || methodology.blockers.includes("activity_profile_not_approved")) {
      recommendedActions.push("Faire valider la règle de comparaison et le profil activité/métrique.");
    }
    if (methodology.blockers.includes("denominator_missing")
      || methodology.blockers.includes("activity_profile_denominator_missing")) {
      recommendedActions.push("Définir et documenter le dénominateur de la métrique.");
    }
    if (methodology.blockers.some(item => item.includes("normalization_not_defined"))) {
      recommendedActions.push("Définir la normalisation et l'unité canonique.");
    }
    if (missingDimensions.length > 0) {
      recommendedActions.push("Renseigner les dimensions requises : " + missingDimensions.join(", ") + ".");
    }
    if (methodology.blockers.includes("activity_profile_missing")) {
      recommendedActions.push("Créer et valider le profil méthodologique de cette activité.");
    }

    return {
      code: metric.code,
      name: metric.name,
      category: metric.category,
      unit: metric.unit,
      direction: metric.direction,
      formula: typeof metric.metadata?.formula === "string" ? metric.metadata.formula : null,
      mappedAt: { code: mappedAt.code, name: mappedAt.name, nodeType: mappedAt.nodeType },
      relevance: mapping.relevance,
      requiredForProfile: mapping.requiredForProfile,
      requiredDimensions,
      missingDimensions,
      comparisonRuleStatus: comparisonRule?.reviewStatus ?? "missing_rule",
      activityProfileStatus: storedProfile?.comparisonReviewStatus ?? "missing_profile",
      methodologyBlockers: methodology.blockers,
      privacyThreshold,
      definitionReady: methodology.eligible && missingDimensions.length === 0,
      recommendedActions,
    };
  });

  return {
    available: true,
    industry: { code: industry.code, name: industry.name, nodeType: industry.nodeType },
    availableDimensions: [...available],
    metrics,
    summary: {
      totalMetrics: metrics.length,
      definitionReady: metrics.filter(metric => metric.definitionReady).length,
      methodologyBlocked: metrics.filter(metric => metric.methodologyBlockers.length > 0).length,
      missingDimensions: metrics.filter(metric => metric.missingDimensions.length > 0).length,
    },
    scoringEnabledInMio: false,
    limitations: [
      "Diagnostic des définitions et dimensions uniquement ; aucune cohorte réelle ni donnée d'entreprise n'a été vérifiée.",
      "Aucun score, percentile ou agrégat n'est calculé.",
      "Le seuil de confidentialité porte sur les organisations distinctes, jamais sur le nombre de lignes.",
      "Les règles et profils en attente de validation ne sont pas comparables.",
    ],
  };
}
