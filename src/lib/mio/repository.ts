import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type MioProjectRecord = { id: string; name: string; description: string; createdAt: string };
export type MioEntryRecord = { id: string; projectId: string; kind: "task" | "note" | "decision"; title: string; body: string; done: boolean; createdAt: string; confidence?: "confirmed" | "probable" | "unverified"; source?: string; verification?: "verified" | "to_check" | "not_applicable" };

function requireClient() {
  const client = getSupabaseBrowserClient();
  if (!client) throw new Error("Backend GENESIS CORE non configuré.");
  return client;
}

/** All Mio data is stored in the existing mio schema, never in public gc_* tables. */
export async function loadMioCloudWorkspace() {
  const client = requireClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) throw new Error("Connexion requise pour accéder à la mémoire cloud.");
  const db = client.schema("mio");
  const [projectsResult, entriesResult] = await Promise.all([
    db.from("projects").select("id,name,description,created_at,updated_at").order("created_at", { ascending: true }),
    db.from("work_items").select("id,project_id,kind,title,content,status,metadata,created_at,updated_at").order("created_at", { ascending: false }),
  ]);
  if (projectsResult.error) throw new Error("Lecture des projets Mio impossible : " + projectsResult.error.message);
  if (entriesResult.error) throw new Error("Lecture des éléments Mio impossible : " + entriesResult.error.message);
  const projects: MioProjectRecord[] = (projectsResult.data ?? []).map((row: any) => ({ id: row.id, name: row.name, description: row.description ?? "", createdAt: row.created_at }));
  const entries: MioEntryRecord[] = (entriesResult.data ?? []).filter((row: any) => row.kind === "task" || row.kind === "note" || row.kind === "decision").map((row: any) => {
    const metadata = (row.metadata ?? {}) as Record<string, unknown>;
    return { id: row.id, projectId: row.project_id ?? "", kind: row.kind, title: row.title, body: row.content ?? "", done: row.status === "done" || row.status === "completed", createdAt: row.created_at, confidence: metadata.confidence === "confirmed" || metadata.confidence === "probable" || metadata.confidence === "unverified" ? metadata.confidence : "unverified", source: typeof metadata.source === "string" ? metadata.source : "", verification: metadata.verification === "verified" || metadata.verification === "not_applicable" || metadata.verification === "to_check" ? metadata.verification : "to_check" };
  });
  return { projects, entries, userId: auth.user.id };
}

/** Upsert-only transfer: it never deletes cloud rows. */
export async function saveMioWorkspaceToCloud(projects: MioProjectRecord[], entries: MioEntryRecord[]) {
  const client = requireClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) throw new Error("Connexion requise avant la synchronisation.");
  const db = client.schema("mio");
  const projectRows = projects.map(project => ({ id: project.id, owner_id: auth.user.id, name: project.name, description: project.description, status: "active", created_at: project.createdAt }));
  if (projectRows.length) { const { error } = await db.from("projects").upsert(projectRows, { onConflict: "id" }); if (error) throw new Error("Enregistrement des projets impossible : " + error.message); }
  const entryRows = entries.map(entry => ({ id: entry.id, owner_id: auth.user.id, project_id: entry.projectId, kind: entry.kind, title: entry.title, content: entry.body, status: entry.done ? "completed" : "open", priority: 3, metadata: { confidence: entry.confidence ?? "unverified", source: entry.source ?? "", verification: entry.verification ?? "to_check" }, created_at: entry.createdAt }));
  if (entryRows.length) { const { error } = await db.from("work_items").upsert(entryRows, { onConflict: "id" }); if (error) throw new Error("Enregistrement des éléments Mio impossible : " + error.message); }
  const { error: activityError } = await db.from("activity").insert({ owner_id: auth.user.id, project_id: null, entity_type: "system", entity_id: null, action: "workspace_synced", details: { projects: projectRows.length, work_items: entryRows.length } });
  return { projectsSaved: projectRows.length, entriesSaved: entryRows.length, activityLogged: !activityError };
}

export async function deleteMioCloudEntry(id: string) {
  const client = requireClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) throw new Error("Connexion requise avant la suppression.");
  const db = client.schema("mio");
  const { data: row, error: readError } = await db.from("work_items")
    .select("project_id,title").eq("id", id).eq("owner_id", auth.user.id).maybeSingle();
  if (readError) throw new Error("Lecture de l’élément impossible : " + readError.message);
  if (!row) throw new Error("Élément introuvable ou accès refusé.");
  const { error } = await db.from("work_items").delete().eq("id", id).eq("owner_id", auth.user.id);
  if (error) throw new Error("Suppression cloud impossible : " + error.message);
  const { error: activityError } = await db.from("activity").insert({
    owner_id: auth.user.id, project_id: row.project_id, entity_type: "work_item",
    entity_id: id, action: "delete", details: { title: row.title },
  });
  if (activityError) throw new Error("Élément supprimé, mais journalisation impossible : " + activityError.message);
}

export async function deleteMioCloudProject(id: string) {
  const client = requireClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) throw new Error("Connexion requise avant la suppression.");
  const db = client.schema("mio");
  const { data: row, error: readError } = await db.from("projects")
    .select("name").eq("id", id).eq("owner_id", auth.user.id).maybeSingle();
  if (readError) throw new Error("Lecture du projet impossible : " + readError.message);
  if (!row) throw new Error("Projet introuvable ou accès refusé.");

  // Remove its work items first; the project FK alone would otherwise detach them.
  const { error: entriesError } = await db.from("work_items")
    .delete().eq("project_id", id).eq("owner_id", auth.user.id);
  if (entriesError) throw new Error("Suppression des éléments du projet impossible : " + entriesError.message);

  const { error } = await db.from("projects").delete().eq("id", id).eq("owner_id", auth.user.id);
  if (error) throw new Error("Suppression du projet cloud impossible : " + error.message);
  const { error: activityError } = await db.from("activity").insert({
    owner_id: auth.user.id, project_id: null, entity_type: "project",
    entity_id: id, action: "delete", details: { name: row.name },
  });
  if (activityError) throw new Error("Projet supprimé, mais journalisation impossible : " + activityError.message);
}
