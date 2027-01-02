import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import catalogData from "@/lib/mio/benchmark/catalog-v1.json";
import type { MioBenchmarkCatalogSnapshot } from "@/lib/mio/benchmark-catalog.mjs";
import {
  getBenchmarkActivityProfile,
  getBenchmarkCatalogSummary,
  getBenchmarkMetricsForIndustry,
  validateBenchmarkCatalogSnapshot,
} from "@/lib/mio/benchmark-catalog.mjs";
import {
  evaluateBenchmarkMetricMethodology,
  getBenchmarkPrivacyThreshold,
} from "@/lib/mio/benchmark-core.mjs";
import { diagnoseBenchmarkComparability } from "@/lib/mio/benchmark-diagnostics.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const catalog = catalogData as MioBenchmarkCatalogSnapshot;
const catalogIntegrity = validateBenchmarkCatalogSnapshot(catalog);
const privateHeaders = { "Cache-Control": "private, no-store" };

/**
 * Mio-only read API. The catalogue is a versioned local snapshot; the only
 * remote request is to verify the authenticated Mio session.
 */
export async function GET(request: Request) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503, headers: privateHeaders });
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401, headers: privateHeaders });
  }

  if (!catalogIntegrity.valid) {
    return NextResponse.json({ error: "Référentiel Benchmark interne indisponible." }, { status: 503, headers: privateHeaders });
  }

  const industryCode = new URL(request.url).searchParams.get("industry");
  if (!industryCode) {
    const summary = getBenchmarkCatalogSummary(catalog);
    const nodes = catalog.taxonomy
      .filter(node => node.active)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code))
      .map(node => ({
        code: node.code,
        name: node.name,
        nodeType: node.nodeType,
        parentCode: catalog.taxonomy.find(parent => parent.sourceId === node.parentSourceId)?.code ?? null,
        localizedNames: node.localizedNames,
        mappedMetricCount: getBenchmarkMetricsForIndustry(catalog, node.code).length,
      }));
    return NextResponse.json({
      catalogVersion: catalog.catalogVersion,
      capturedAt: catalog.capturedAt,
      summary,
      nodes,
      methodologyApproved: (summary.ruleStatuses.approved ?? 0) > 0,
    }, { headers: privateHeaders });
  }

  if (!/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(industryCode)) {
    return NextResponse.json({ error: "Code de secteur invalide." }, { status: 400, headers: privateHeaders });
  }

  const industry = catalog.taxonomy.find(node => node.code === industryCode && node.active);
  if (!industry) {
    return NextResponse.json({ error: "Activité ou secteur introuvable." }, { status: 404, headers: privateHeaders });
  }

  const dimensionsRaw = new URL(request.url).searchParams.get("dimensions") ?? "";
  if (dimensionsRaw.length > 1000) {
    return NextResponse.json({ error: "Liste de dimensions trop longue." }, { status: 400, headers: privateHeaders });
  }
  const availableDimensions = dimensionsRaw ? dimensionsRaw.split(",").map(value => value.trim()).filter(Boolean) : [];
  if (availableDimensions.length > 30 || availableDimensions.some(value => !/^[a-z0-9_]{1,80}$/i.test(value))) {
    return NextResponse.json({ error: "Dimensions de comparabilité invalides." }, { status: 400, headers: privateHeaders });
  }
  const diagnostic = diagnoseBenchmarkComparability(catalog, industry.code, availableDimensions);
  if (!diagnostic.available) {
    return NextResponse.json({ error: "Diagnostic de comparabilité indisponible." }, { status: 503, headers: privateHeaders });
  }
  const readinessByMetric = new Map(diagnostic.metrics.map(metric => [metric.code, metric]));

  const metrics = getBenchmarkMetricsForIndustry(catalog, industry.code).map(({ metric, mapping, mappedAt }) => {
    const comparisonRule = catalog.comparisonRules.find(rule => rule.metricSourceId === metric.sourceId) ?? null;
    const storedProfile = getBenchmarkActivityProfile(catalog, industry.sourceId, metric.sourceId);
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
    const privacyThreshold = getBenchmarkPrivacyThreshold(
      0,
      Math.max(comparisonRule?.minimumSampleSize ?? 0, storedProfile?.minimumSampleSize ?? 0),
    );
    const readiness = readinessByMetric.get(metric.code);

    return {
      code: metric.code,
      name: metric.name,
      category: metric.category,
      description: metric.description,
      formula: typeof metric.metadata?.formula === "string" ? metric.metadata.formula : null,
      unit: metric.unit,
      valueType: metric.valueType,
      direction: metric.direction,
      relevance: mapping.relevance,
      requiredForProfile: mapping.requiredForProfile,
      mappedAt: { code: mappedAt.code, name: mappedAt.name, nodeType: mappedAt.nodeType },
      methodologyStatus: comparisonRule?.reviewStatus ?? "missing_rule",
      activityProfileStatus: storedProfile?.comparisonReviewStatus ?? "missing_profile",
      methodologyBlockers: methodology.blockers,
      requiredDimensions: readiness?.requiredDimensions ?? [],
      missingDimensions: readiness?.missingDimensions ?? [],
      recommendedActions: readiness?.recommendedActions ?? [],
      availableForComparison: readiness?.readyForComparison ?? false,
      privacyThreshold,
    };
  });

  return NextResponse.json({
    catalogVersion: catalog.catalogVersion,
    capturedAt: catalog.capturedAt,
    industry: {
      code: industry.code,
      name: industry.name,
      localizedNames: industry.localizedNames,
      nodeType: industry.nodeType,
    },
    diagnostic: {
      summary: diagnostic.summary,
      availableDimensions: diagnostic.availableDimensions,
      scoringEnabledInMio: diagnostic.scoringEnabledInMio,
    },
    metrics,
    availableForComparison: diagnostic.summary.readyForComparison > 0,
  }, { headers: privateHeaders });
}
