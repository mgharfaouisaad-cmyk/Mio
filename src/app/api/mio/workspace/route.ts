import { NextResponse } from "next/server";
import { isMioSameOriginMutation, readMioJsonBody } from "@/lib/mio/request-guards.mjs";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProjectInput = { id: string; name: string; description: string; createdAt: string };
type EntryInput = { id: string; projectId: string; kind: "task" | "note" | "decision"; title: string; body: string; done: boolean; createdAt: string; confidence?: string; source?: string; verification?: string; decisionStatus?: string };
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export async function GET() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const db = supabase.schema("mio");
  const [p, e, d, m, s, docs, a] = await Promise.all([
    db.from("projects").select("id,name,description,status,created_at,updated_at").eq("owner_id", user.id).order("created_at", { ascending: true }),
    db.from("work_items").select("id,project_id,kind,title,content,status,priority,metadata,created_at,updated_at").eq("owner_id", user.id).order("created_at", { ascending: false }),
    db.from("dossiers").select("id").eq("owner_id", user.id).limit(1),
    db.from("memories").select("id").eq("owner_id", user.id).limit(1),
    db.from("sources").select("id").eq("owner_id", user.id).limit(1),
    db.from("documents").select("id").eq("owner_id", user.id).limit(1),
    db.from("activity").select("id").eq("owner_id", user.id).limit(1),
  ]);
  if ([p,e,d,m,s,docs,a].some(x => x.error)) return NextResponse.json({ error: "Lecture de l’espace Mio impossible." }, { status: 503 });
  return NextResponse.json({ userId: user.id, projects: p.data ?? [], entries: e.data ?? [], hasCloudData: Boolean(p.data?.length || e.data?.length || d.data?.length || m.data?.length || s.data?.length || docs.data?.length || a.data?.length) });
}

export async function POST(request: Request) {
  if (!isMioSameOriginMutation(request)) return NextResponse.json({ error: "Origine de requête non autorisée." }, { status: 403 });
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const parsed = await readMioJsonBody<{ projects?: unknown; entries?: unknown }>(request, 96 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const projects = parsed.value.projects;
  const entries = parsed.value.entries;
  if (!Array.isArray(projects) || !Array.isArray(entries) || projects.length > 200 || entries.length > 1000) return NextResponse.json({ error: "Lot de synchronisation invalide." }, { status: 400 });
  const validProject = (x: unknown): x is ProjectInput => isRecord(x) && typeof x.id === "string" && idPattern.test(x.id) && typeof x.name === "string" && x.name.trim().length > 0 && x.name.length <= 240 && typeof x.description === "string" && x.description.length <= 12000 && typeof x.createdAt === "string";
  const validEntry = (x: unknown): x is EntryInput => isRecord(x) && typeof x.id === "string" && idPattern.test(x.id) && typeof x.projectId === "string" && (x.projectId === "" || idPattern.test(x.projectId)) && ["task","note","decision"].includes(String(x.kind)) && typeof x.title === "string" && x.title.trim().length > 0 && x.title.length <= 240 && typeof x.body === "string" && x.body.length <= 12000 && typeof x.done === "boolean" && typeof x.createdAt === "string";
  if (!projects.every(validProject) || !entries.every(validEntry)) return NextResponse.json({ error: "Enregistrements invalides." }, { status: 400 });
  const db = supabase.schema("mio");
  let projectsSaved = 0, entriesSaved = 0;
  for (const project of projects) {
    const { data: current, error: readError } = await db.from("projects").select("id,updated_at,name,description").eq("id", project.id).eq("owner_id", user.id).maybeSingle();
    if (readError) return NextResponse.json({ error: "Lecture du projet impossible." }, { status: 503 });
    if (!current) {
      const { error } = await db.from("projects").insert({ id: project.id, owner_id: user.id, name: project.name.trim(), description: project.description, status: "active", created_at: project.createdAt });
      if (error) return NextResponse.json({ error: error.code === "23505" ? "Conflit de synchronisation du projet. Recharge la mémoire cloud." : "Création du projet impossible." }, { status: error.code === "23505" ? 409 : 503 });
    } else {
      if (current.name === project.name.trim() && (current.description ?? "") === project.description) continue;
      let q = db.from("projects").update({ name: project.name.trim(), description: project.description, status: "active", updated_at: new Date().toISOString() }).eq("id", project.id).eq("owner_id", user.id);
      q = current.updated_at ? q.eq("updated_at", current.updated_at) : q.is("updated_at", null);
      const { data, error } = await q.select("id").maybeSingle();
      if (error) return NextResponse.json({ error: "Enregistrement du projet impossible." }, { status: 503 });
      if (!data) return NextResponse.json({ error: "Conflit de synchronisation du projet. Recharge la mémoire cloud." }, { status: 409 });
    }
    projectsSaved++;
  }
  for (const entry of entries) {
    const metadata = { confidence: entry.confidence ?? "unverified", source: entry.source ?? "", verification: entry.verification ?? "to_check", decisionStatus: entry.kind === "decision" ? (entry.decisionStatus ?? "active") : null };
    const { data: current, error: readError } = await db.from("work_items").select("id,updated_at,project_id,kind,title,content,status,metadata").eq("id", entry.id).eq("owner_id", user.id).maybeSingle();
    if (readError) return NextResponse.json({ error: "Lecture de l’élément impossible." }, { status: 503 });
    const values = { project_id: entry.projectId || null, kind: entry.kind, title: entry.title.trim(), content: entry.body, status: entry.done ? "completed" : "open", priority: 3, metadata, updated_at: new Date().toISOString() };
    if (!current) {
      const { error } = await db.from("work_items").insert({ id: entry.id, owner_id: user.id, ...values, created_at: entry.createdAt });
      if (error) return NextResponse.json({ error: error.code === "23505" ? "Conflit de synchronisation de l’élément." : "Création de l’élément impossible." }, { status: error.code === "23505" ? 409 : 503 });
    } else {
      const same = current.project_id === values.project_id && current.kind === values.kind && current.title === values.title && (current.content ?? "") === values.content && current.status === values.status && JSON.stringify(current.metadata ?? {}) === JSON.stringify(metadata);
      if (same) continue;
      let q = db.from("work_items").update(values).eq("id", entry.id).eq("owner_id", user.id);
      q = current.updated_at ? q.eq("updated_at", current.updated_at) : q.is("updated_at", null);
      const { data, error } = await q.select("id").maybeSingle();
      if (error) return NextResponse.json({ error: "Enregistrement de l’élément impossible." }, { status: 503 });
      if (!data) return NextResponse.json({ error: "Conflit de synchronisation de l’élément. Recharge la mémoire cloud." }, { status: 409 });
    }
    entriesSaved++;
  }
  const { error: activityError } = await db.from("activity").insert({ owner_id: user.id, project_id: null, entity_type: "system", entity_id: null, action: "workspace_synced", details: { projects: projectsSaved, work_items: entriesSaved, concurrency: "server_compare_and_set" } });
  return NextResponse.json({ projectsSaved, entriesSaved, activityLogged: !activityError, concurrency: "server_compare_and_set" });
}

export async function DELETE(request: Request) {
  if (!isMioSameOriginMutation(request)) return NextResponse.json({ error: "Origine de requête non autorisée." }, { status: 403 });
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const params = new URL(request.url).searchParams, id = params.get("id"), type = params.get("type");
  if (!id || !idPattern.test(id) || (type !== "project" && type !== "entry")) return NextResponse.json({ error: "Cible de suppression invalide." }, { status: 400 });
  const db = supabase.schema("mio");
  if (type === "entry") {
    const { data: row, error: readError } = await db.from("work_items").select("project_id,title").eq("id", id).eq("owner_id", user.id).maybeSingle();
    if (readError) return NextResponse.json({ error: "Lecture de l’élément impossible." }, { status: 503 });
    if (!row) return NextResponse.json({ error: "Élément introuvable ou accès refusé." }, { status: 404 });
    const { error } = await db.from("work_items").delete().eq("id", id).eq("owner_id", user.id);
    if (error) return NextResponse.json({ error: "Suppression impossible." }, { status: 503 });
    await db.from("activity").insert({ owner_id: user.id, project_id: row.project_id, entity_type: "work_item", entity_id: id, action: "delete", details: { title: row.title } });
  } else {
    const { data: row, error: readError } = await db.from("projects").select("name").eq("id", id).eq("owner_id", user.id).maybeSingle();
    if (readError) return NextResponse.json({ error: "Lecture du projet impossible." }, { status: 503 });
    if (!row) return NextResponse.json({ error: "Projet introuvable ou accès refusé." }, { status: 404 });
    const { error: childError } = await db.from("work_items").delete().eq("project_id", id).eq("owner_id", user.id);
    if (childError) return NextResponse.json({ error: "Suppression des éléments du projet impossible." }, { status: 503 });
    const { error } = await db.from("projects").delete().eq("id", id).eq("owner_id", user.id);
    if (error) return NextResponse.json({ error: "Suppression du projet impossible." }, { status: 503 });
    await db.from("activity").insert({ owner_id: user.id, project_id: null, entity_type: "project", entity_id: id, action: "delete", details: { name: row.name } });
  }
  return NextResponse.json({ deleted: true });
}
