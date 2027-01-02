"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BarChart3, Search, ShieldCheck } from "lucide-react";

type CatalogSummary = {
  taxonomyNodes: number;
  metrics: number;
  categories: Record<string, number>;
  ruleStatuses: Record<string, number>;
  profileStatuses: Record<string, number>;
};

type Industry = {
  code: string;
  name: string;
  nodeType: string;
  parentCode: string | null;
  localizedNames: Record<string, string> | null;
  mappedMetricCount: number;
};

type BenchmarkMetric = {
  code: string;
  name: string;
  category: string;
  description: string | null;
  formula: string | null;
  unit: string;
  valueType: string;
  direction: string;
  relevance: string;
  requiredForProfile: boolean;
  mappedAt: { code: string; name: string; nodeType: string };
  methodologyStatus: string;
  activityProfileStatus: string;
  methodologyBlockers: string[];
  requiredDimensions: string[];
  missingDimensions: string[];
  recommendedActions: string[];
  definitionReady: boolean;
  privacyThreshold: number;
};

type DiagnosticSummary = {
  totalMetrics: number;
  definitionReady: number;
  methodologyBlocked: number;
  missingDimensions: number;
};

const categoryLabels: Record<string, string> = {
  customer: "Clients",
  financial: "Finance",
  operations: "Opérations",
  people: "Personnel",
  productivity: "Productivité",
  quality: "Qualité",
  risk: "Risque",
  sustainability: "Durabilité",
};

const directionLabels: Record<string, string> = {
  higher_is_better: "Plus élevé = meilleur",
  lower_is_better: "Plus faible = meilleur",
  target_range: "Plage cible",
  informational: "Indicateur descriptif",
};

export default function MioBenchmarkPage() {
  const [summary, setSummary] = useState<CatalogSummary | null>(null);
  const [nodes, setNodes] = useState<Industry[]>([]);
  const [catalogVersion, setCatalogVersion] = useState("");
  const [capturedAt, setCapturedAt] = useState("");
  const [selectedIndustryCode, setSelectedIndustryCode] = useState("");
  const [industry, setIndustry] = useState<Industry | null>(null);
  const [metrics, setMetrics] = useState<BenchmarkMetric[]>([]);
  const [diagnosticSummary, setDiagnosticSummary] = useState<DiagnosticSummary | null>(null);
  const [search, setSearch] = useState("");
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadCatalog() {
      setLoadingCatalog(true);
      setError("");
      try {
        const response = await fetch("/api/mio/benchmark/catalog", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Catalogue Benchmark indisponible.");
        setSummary(result.summary ?? null);
        setCatalogVersion(typeof result.catalogVersion === "string" ? result.catalogVersion : "");
        setCapturedAt(typeof result.capturedAt === "string" ? result.capturedAt : "");
        const availableNodes = Array.isArray(result.nodes) ? result.nodes as Industry[] : [];
        setNodes(availableNodes);
        if (availableNodes.length > 0) {
          const defaultNode = availableNodes.find(node => node.nodeType === "subsector" && node.mappedMetricCount > 0)
            ?? availableNodes.find(node => node.nodeType === "sector")
            ?? availableNodes[0];
          setSelectedIndustryCode(current => current || defaultNode.code);
        }
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Lecture du catalogue impossible.");
      } finally {
        if (!controller.signal.aborted) setLoadingCatalog(false);
      }
    }
    void loadCatalog();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedIndustryCode) return;
    const controller = new AbortController();
    async function loadMetrics() {
      setLoadingMetrics(true);
      setError("");
      try {
        const response = await fetch("/api/mio/benchmark/catalog?industry=" + encodeURIComponent(selectedIndustryCode), {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Métriques indisponibles.");
        setIndustry(result.industry ?? null);
        setMetrics(Array.isArray(result.metrics) ? result.metrics : []);
        setDiagnosticSummary(result.diagnostic?.summary ?? null);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Lecture des métriques impossible.");
      } finally {
        if (!controller.signal.aborted) setLoadingMetrics(false);
      }
    }
    void loadMetrics();
    return () => controller.abort();
  }, [selectedIndustryCode]);

  const visibleMetrics = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("fr");
    if (!term) return metrics;
    return metrics.filter(metric =>
      [metric.name, metric.code, metric.category, metric.description ?? "", metric.formula ?? ""]
        .some(value => value.toLocaleLowerCase("fr").includes(term))
    );
  }, [metrics, search]);

  const categoryCount = summary ? Object.keys(summary.categories).length : 0;
  const pendingRules = summary?.ruleStatuses.pending_review ?? 0;
  const pendingProfiles = summary?.profileStatuses.pending_review ?? 0;

  return (
    <main style={{ minHeight: "100vh", background: "#080d18", color: "#eef4ff", padding: "28px clamp(16px,4vw,54px) 64px" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, borderBottom: "1px solid rgba(159,181,214,.14)", paddingBottom: 18, marginBottom: 34 }}>
          <div>
            <a href="/mio" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#68e1df", fontSize: 13 }}>
              <ArrowLeft size={15}/> Retour à Mio
            </a>
            <div style={{ marginTop: 12, fontSize: 11, letterSpacing: ".18em", color: "#68e1df", fontWeight: 700 }}>GENESIS CORE · CAPACITÉ INTÉGRÉE</div>
            <h1 style={{ fontSize: "clamp(28px,4vw,42px)", lineHeight: 1.1, margin: "10px 0 0", letterSpacing: "-.04em" }}>GENESIS Benchmark</h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#9fb1ca", fontSize: 12 }}>
            <ShieldCheck size={17}/> Référentiel local versionné
          </div>
        </header>

        <p style={{ color: "#aab8ce", maxWidth: 760, lineHeight: 1.7, marginBottom: 26 }}>
          Explore la taxonomie sectorielle et les indicateurs disponibles. Les règles méthodologiques restent soumises à validation : aucun score ni classement n'est calculé à ce stade.
        </p>

        {error && <div role="alert" style={{ border: "1px solid rgba(240,120,120,.4)", background: "rgba(140,40,40,.12)", color: "#ffc2c2", borderRadius: 12, padding: 14, marginBottom: 18 }}>{error}</div>}

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12, marginBottom: 24 }}>
          {[
            ["Nœuds taxonomiques", summary?.taxonomyNodes ?? "—"],
            ["Indicateurs", summary?.metrics ?? "—"],
            ["Catégories", categoryCount || "—"],
            ["Règles en revue", pendingRules || 0],
            ["Profils en revue", pendingProfiles || 0],
          ].map(([label, value]) => (
            <div key={String(label)} style={{ border: "1px solid rgba(159,181,214,.14)", borderRadius: 14, background: "rgba(16,26,43,.8)", padding: 16 }}>
              <div style={{ color: "#8fa3bd", fontSize: 12 }}>{label}</div>
              <div style={{ color: "#68e1df", fontSize: 27, fontWeight: 800, marginTop: 8 }}>{value}</div>
            </div>
          ))}
        </section>

        <section style={{ border: "1px solid rgba(159,181,214,.14)", borderRadius: 16, background: "rgba(16,26,43,.78)", padding: 18, marginBottom: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: 17, margin: 0 }}>Référentiel par secteur</h2>
              <p style={{ color: "#91a5be", fontSize: 12, margin: "6px 0 0" }}>Les métriques héritent des mappings du sous-secteur parent.</p>
            </div>
            <select
              aria-label="Choisir un niveau de taxonomie"
              value={selectedIndustryCode}
              onChange={event => setSelectedIndustryCode(event.target.value)}
              disabled={loadingCatalog || nodes.length === 0}
              style={{ minWidth: 280, maxWidth: "100%", padding: "11px 12px", borderRadius: 10, border: "1px solid rgba(159,181,214,.22)", background: "#091221", color: "#eef4ff" }}
            >
              {(["sector", "subsector", "activity"] as const).map(type => (
                <optgroup key={type} label={type === "sector" ? "Secteurs" : type === "subsector" ? "Sous-secteurs" : "Activités"}>
                  {nodes.filter(node => node.nodeType === type).map(node => (
                    <option key={node.code} value={node.code}>
                      {node.name}{node.mappedMetricCount > 0 ? ` · ${node.mappedMetricCount} KPI` : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {loadingCatalog ? <p style={{ color: "#91a5be" }}>Chargement du catalogue…</p> : !summary ? <p style={{ color: "#91a5be" }}>Catalogue non disponible.</p> : (
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", color: "#91a5be", fontSize: 12 }}>
              <span>Version : {catalogVersion || "non renseignée"} · capture {capturedAt || "—"}</span>
              <span>{industry ? industry.name : "Sélectionne un secteur pour voir ses indicateurs."}</span>
            </div>
          )}
        </section>

        <section>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: 18, margin: 0 }}>Indicateurs sectoriels</h2>
              <p style={{ color: "#91a5be", fontSize: 12, margin: "6px 0 0" }}>{visibleMetrics.length} indicateur(s) dans le périmètre sélectionné</p>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid rgba(159,181,214,.18)", borderRadius: 10, padding: "9px 12px", background: "#0b1525" }}>
              <Search size={15} color="#91a5be"/>
              <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Rechercher un indicateur" style={{ width: 220, maxWidth: "55vw", border: 0, outline: 0, background: "transparent", color: "#eef4ff", fontSize: 13 }}/>
            </label>
          </div>

          {diagnosticSummary && <div style={{ border: "1px solid rgba(159,181,214,.14)", borderRadius: 12, background: "rgba(16,26,43,.55)", padding: 13, marginBottom: 14, color: "#aab8ce", fontSize: 12 }}>
            Diagnostic : {diagnosticSummary.definitionReady} / {diagnosticSummary.totalMetrics} définition(s) complète(s) · {diagnosticSummary.methodologyBlocked} méthode(s) à valider · {diagnosticSummary.missingDimensions} indicateur(s) avec dimensions manquantes.
          </div>}
          {loadingMetrics ? <p style={{ color: "#91a5be" }}>Chargement des indicateurs…</p> : visibleMetrics.length === 0 ? (
            <div style={{ border: "1px dashed rgba(159,181,214,.22)", borderRadius: 14, padding: 24, color: "#91a5be" }}>Aucun indicateur mappé pour ce secteur dans le référentiel actuel.</div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))", gap: 13 }}>
              {visibleMetrics.map(metric => (
                <article key={metric.code} style={{ border: "1px solid rgba(159,181,214,.14)", borderRadius: 14, background: "rgba(16,26,43,.82)", padding: 17 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start" }}>
                    <div>
                      <div style={{ color: "#68e1df", fontSize: 11, textTransform: "uppercase", letterSpacing: ".1em" }}>{categoryLabels[metric.category] ?? metric.category}</div>
                      <h3 style={{ fontSize: 16, margin: "7px 0 5px" }}>{metric.name}</h3>
                      <div style={{ color: "#8296b0", fontSize: 11 }}>{metric.code}</div>
                    </div>
                    <span style={{
                      border: "1px solid " + (metric.definitionReady ? "rgba(104,225,223,.4)" : "rgba(239,180,90,.35)"),
                      color: metric.definitionReady ? "#68e1df" : "#efc27e",
                      background: metric.definitionReady ? "rgba(104,225,223,.08)" : "rgba(160,110,35,.12)",
                      borderRadius: 99, padding: "5px 8px", fontSize: 10, whiteSpace: "nowrap",
                    }}>{metric.definitionReady ? "Définitions complètes" : "À compléter"}</span>
                  </div>
                  {metric.description && <p style={{ color: "#aab8ce", fontSize: 12, lineHeight: 1.6, margin: "12px 0" }}>{metric.description}</p>}
                  {metric.formula && <div style={{ borderRadius: 9, background: "rgba(6,13,24,.7)", padding: 10, color: "#c8d7ea", fontSize: 11, lineHeight: 1.5, overflowWrap: "anywhere" }}>Formule : {metric.formula}</div>}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 12 }}>
                    <span style={{ border: "1px solid rgba(159,181,214,.16)", borderRadius: 99, padding: "5px 8px", color: "#b8c8dc", fontSize: 10 }}>{metric.unit}</span>
                    <span style={{ border: "1px solid rgba(159,181,214,.16)", borderRadius: 99, padding: "5px 8px", color: "#b8c8dc", fontSize: 10 }}>{directionLabels[metric.direction] ?? metric.direction}</span>
                    <span style={{ border: "1px solid rgba(159,181,214,.16)", borderRadius: 99, padding: "5px 8px", color: "#b8c8dc", fontSize: 10 }}>Seuil : {metric.privacyThreshold} organisations</span>
                  </div>
                  <div style={{ borderTop: "1px solid rgba(159,181,214,.12)", marginTop: 14, paddingTop: 11, color: "#91a5be", fontSize: 11, lineHeight: 1.6 }}>
                    <div>Mapping : {metric.mappedAt.name}</div>
                    <div>Profil : {metric.activityProfileStatus} · Méthode : {metric.methodologyStatus}</div>
                    {metric.methodologyBlockers.length > 0 && <div style={{ color: "#efc27e", marginTop: 5 }}>Validation méthodologique : {metric.methodologyBlockers.length} point(s)</div>}
                    <div style={{ marginTop: 5 }}>Dimensions requises : {metric.requiredDimensions.length ? metric.requiredDimensions.join(", ") : "à définir"}</div>
                    {metric.missingDimensions.length > 0 && <div style={{ color: "#efc27e", marginTop: 4 }}>Dimensions non renseignées : {metric.missingDimensions.join(", ")}</div>}
                    {metric.recommendedActions.length > 0 && <ul style={{ margin: "8px 0 0", paddingLeft: 17, color: "#b8c8dc" }}>{metric.recommendedActions.slice(0, 3).map((action,index) => <li key={index}>{action}</li>)}</ul>}
                    <div style={{ marginTop: 7, color: "#8296b0" }}>{metric.requiredForProfile ? "Requise pour le profil" : "Indicateur complémentaire"} · {metric.relevance}</div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer style={{ borderTop: "1px solid rgba(159,181,214,.14)", marginTop: 36, paddingTop: 18, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", color: "#718198", fontSize: 11 }}>
          <span>GENESIS Benchmark · Référentiel interne · Aucune donnée d'entreprise affichée</span>
          <span><BarChart3 size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: 5 }}/> Aucun score n'est calculé dans cette version de Mio</span>
        </footer>
      </div>
    </main>
  );
}

