import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isMioSameOriginMutation, readMioJsonBody } from "@/lib/mio/request-guards.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const db = supabase.schema("mio");
  const [p, d, m, s, f, w, a] = await Promise.all([
    db.from("projects").select("id,name").eq("owner_id", user.id).order("created_at"),
    db.from("dossiers").select("id,title,description,status,project_id,content").eq("owner_id", user.id).order("updated_at", { ascending: false }),
    db.from("memories").select("id,title,content,category,confidence,status,project_id,source_id").eq("owner_id", user.id).order("updated_at", { ascending: false }),
    db.from("sources").select("id,title,source_type,source_uri,excerpt,project_id,dossier_id").eq("owner_id", user.id).order("captured_at", { ascending: false }),
    db.from("documents").select("id,filename,mime_type,size_bytes,storage_path,project_id,dossier_id,source_id,metadata").eq("owner_id", user.id).order("created_at", { ascending: false }),
    db.from("work_items").select("id,title,content,kind,status,project_id,dossier_id,source_id,created_at,metadata").eq("owner_id", user.id).order("created_at", { ascending: false }),
    db.from("activity").select("id,project_id,entity_type,entity_id,action,details,created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(40),
  ]);
  if ([p,d,m,s,f,w,a].some(result => result.error)) return NextResponse.json({ error: "Lecture de l’espace de connaissance impossible." }, { status: 503 });
  return NextResponse.json({ userId: user.id, projects: p.data ?? [], dossiers: d.data ?? [], memories: m.data ?? [], sources: s.data ?? [], documents: f.data ?? [], workItems: w.data ?? [], activity: a.data ?? [] });
}

type KnowledgeMutation = {
  action?: unknown; id?: unknown; projectId?: unknown; dossierId?: unknown; sourceId?: unknown;
  title?: unknown; description?: unknown; content?: unknown; category?: unknown; confidence?: unknown;
  sourceType?: unknown; sourceUri?: unknown; excerpt?: unknown; status?: unknown;
};

const validId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const validText = (value: unknown, max: number, allowEmpty = false): value is string =>
  typeof value === "string" && value.length <= max && (allowEmpty || value.trim().length > 0);

export async function POST(request: Request) {
  if (!isMioSameOriginMutation(request)) return NextResponse.json({ error: "Origine de requête non autorisée." }, { status: 403 });
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const parsed = await readMioJsonBody<KnowledgeMutation>(request, 24 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const body = parsed.value;
  const action = body.action;
  const allowed = ["create_dossier","create_memory","create_source","update_dossier","update_memory","update_source","supersede_memory","delete_dossier","delete_memory","delete_source"];
  if (typeof action !== "string" || !allowed.includes(action)) return NextResponse.json({ error: "Opération de mémoire invalide." }, { status: 400 });
  const db = supabase.schema("mio");
  const projectId = validId(body.projectId) ? body.projectId : null;
  const dossierId = validId(body.dossierId) ? body.dossierId : null;
  const sourceId = validId(body.sourceId) ? body.sourceId : null;
  let activityProjectId = projectId;
  const writeActivity = async (entityType: string, entityId: string | null, operation: string, details: Record<string, unknown> = {}) => {
    const { error } = await db.from("activity").insert({ owner_id: user.id, project_id: activityProjectId, entity_type: entityType, entity_id: entityId, action: operation, details });
    return !error;
  };
  if (projectId) {
    const { data, error } = await db.from("projects").select("id").eq("id", projectId).eq("owner_id", user.id).maybeSingle();
    if (error) return NextResponse.json({ error: "Vérification du projet impossible." }, { status: 503 });
    if (!data) return NextResponse.json({ error: "Projet inexistant ou non autorisé." }, { status: 400 });
  }
  if (dossierId) {
    const { data, error } = await db.from("dossiers").select("id,project_id").eq("id", dossierId).eq("owner_id", user.id).maybeSingle();
    if (error) return NextResponse.json({ error: "Vérification du dossier impossible." }, { status: 503 });
    if (!data || (projectId && data.project_id !== projectId)) return NextResponse.json({ error: "Dossier inexistant ou hors du projet actif." }, { status: 400 });
  }
  if (action.startsWith("create_")) {
    if (!validText(body.title, 250) || !validText(body.description ?? "", 4000, true) || !validText(body.content ?? "", 20000, true)) return NextResponse.json({ error: "Titre, description ou contenu invalide." }, { status: 400 });
    let result: { data: { id: string } | null; error: { message: string } | null };
    if (action === "create_dossier") {
      if (!projectId) return NextResponse.json({ error: "Un projet est requis pour créer un dossier." }, { status: 400 });
      result = await db.from("dossiers").insert({ owner_id: user.id, project_id: projectId, title: (body.title as string).trim(), description: (body.description as string || "").trim() || null }).select("id").single();
    } else if (action === "create_memory") {
      if (!validText(body.content, 20000)) return NextResponse.json({ error: "Le contenu de la mémoire est obligatoire." }, { status: 400 });
      if (body.confidence !== undefined && !["confirmed","probable","unverified","assumption"].includes(String(body.confidence))) return NextResponse.json({ error: "Niveau de confiance invalide." }, { status: 400 });
      if (sourceId) {
        const { data: source, error } = await db.from("sources").select("id,project_id").eq("id", sourceId).eq("owner_id", user.id).maybeSingle();
        if (error) return NextResponse.json({ error: "Vérification de la source impossible." }, { status: 503 });
        if (!source || (source.project_id && source.project_id !== projectId)) return NextResponse.json({ error: "Source hors du périmètre du projet." }, { status: 400 });
      }
      result = await db.from("memories").insert({ owner_id: user.id, project_id: projectId, source_id: sourceId, title: (body.title as string).trim(), content: (body.content as string).trim(), category: validText(body.category, 80) ? body.category : "general", confidence: validText(body.confidence, 30) ? body.confidence : "unverified", verified_at: body.confidence === "confirmed" ? new Date().toISOString() : null }).select("id").single();
    } else {
      if (dossierId && !projectId) return NextResponse.json({ error: "Projet requis pour rattacher un dossier." }, { status: 400 });
      if (body.sourceUri && (!validText(body.sourceUri, 2048) || !/^https?:\/\//i.test(body.sourceUri as string))) return NextResponse.json({ error: "URL de source invalide." }, { status: 400 });
      result = await db.from("sources").insert({ owner_id: user.id, project_id: projectId, dossier_id: dossierId, source_type: validText(body.sourceType, 40) ? body.sourceType : "manual", title: (body.title as string).trim(), source_uri: validText(body.sourceUri, 2048) ? body.sourceUri.trim() || null : null, excerpt: validText(body.excerpt, 12000, true) ? body.excerpt.trim() || null : null }).select("id").single();
    }
    if (result.error || !result.data) return NextResponse.json({ error: "Enregistrement impossible." }, { status: 503 });
    const type = action === "create_dossier" ? "dossier" : action === "create_memory" ? "memory" : "source";
    const activityLogged = await writeActivity(type, result.data.id, action.replace("create_", action === "create_source" ? "capture" : "create"), { title: (body.title as string).trim() });
    return NextResponse.json({ id: result.data.id, activityLogged });
  }
  if (!validId(body.id)) return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
  const table = action.includes("dossier") ? "dossiers" : action.includes("memory") ? "memories" : "sources";
  const { data: existing, error: existingError } = await db.from(table).select("id,project_id").eq("id", body.id).eq("owner_id", user.id).maybeSingle();
  if (existingError) return NextResponse.json({ error: "Vérification de l’élément impossible." }, { status: 503 });
  if (!existing) return NextResponse.json({ error: "Élément introuvable ou non autorisé." }, { status: 404 });
  activityProjectId = existing.project_id;
  if (action.startsWith("delete_")) {
    const { error } = await db.from(table).delete().eq("id", body.id).eq("owner_id", user.id);
    if (error) return NextResponse.json({ error: "Suppression impossible." }, { status: 503 });
    return NextResponse.json({ deleted: true, activityLogged: await writeActivity(table === "dossiers" ? "dossier" : table === "memories" ? "memory" : "source", body.id, "delete") });
  }
  if (action === "supersede_memory") {
    const { data, error } = await db.from("memories").update({ status: "superseded" }).eq("id", body.id).eq("owner_id", user.id).eq("status", "active").select("id").maybeSingle();
    if (error) return NextResponse.json({ error: "Mise à jour du statut impossible." }, { status: 503 });
    if (!data) return NextResponse.json({ error: "Mémoire introuvable ou déjà modifiée." }, { status: 409 });
    return NextResponse.json({ updated: true, activityLogged: await writeActivity("memory", body.id, "supersede") });
  }
  if (!validText(body.title, 250)) return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
  let values: Record<string, unknown> = { title: body.title.trim() };
  if (action === "update_dossier") {
    if (!validText(body.description ?? "", 4000, true) || !["open","in_progress","blocked","completed","archived"].includes(String(body.status))) return NextResponse.json({ error: "Description ou statut invalide." }, { status: 400 });
    values = { ...values, description: (body.description as string || "").trim() || null, status: body.status };
  } else if (action === "update_memory") {
    if (!validText(body.content, 20000) || !["confirmed","probable","unverified","assumption"].includes(String(body.confidence))) return NextResponse.json({ error: "Contenu ou confiance invalide." }, { status: 400 });
    values = { ...values, content: body.content.trim(), confidence: body.confidence, verified_at: body.confidence === "confirmed" ? new Date().toISOString() : null };
  } else {
    if (body.sourceUri && (!validText(body.sourceUri, 2048) || !/^https?:\/\//i.test(body.sourceUri as string))) return NextResponse.json({ error: "URL invalide." }, { status: 400 });
    if (!validText(body.excerpt ?? "", 12000, true)) return NextResponse.json({ error: "Extrait invalide." }, { status: 400 });
    values = { ...values, source_uri: validText(body.sourceUri, 2048) ? body.sourceUri.trim() || null : null, excerpt: (body.excerpt as string || "").trim() || null };
  }
  const { data, error } = await db.from(table).update(values).eq("id", body.id).eq("owner_id", user.id).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "Modification impossible." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Élément introuvable." }, { status: 404 });
  return NextResponse.json({ updated: true, activityLogged: await writeActivity(table === "dossiers" ? "dossier" : table === "memories" ? "memory" : "source", body.id, "update", { title: (body.title as string).trim() }) });
}
