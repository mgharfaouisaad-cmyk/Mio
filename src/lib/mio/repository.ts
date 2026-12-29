import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type MioProjectRecord = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
};

export type MioEntryRecord = {
  id: string;
  projectId: string;
  kind: "task" | "note" | "decision";
  title: string;
  body: string;
  done: boolean;
  createdAt: string;
  confidence?: "confirmed" | "probable" | "unverified";
  source?: string;
  verification?: "verified" | "to_check" | "not_applicable";
};

function requireClient() {
  const client = getSupabaseBrowserClient();
  if (!client) throw new Error("Backend GENESIS CORE non configuré.");
  return client;
}

/** Reads only rows visible to the signed-in owner through Supabase RLS. */
export async function loadMioCloudWorkspace() {
  const client = requireClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) throw new Error("Connexion requise pour accéder à la mémoire cloud.");

  const [projectsResult, entriesResult] = await Promise.all([
    client.from("gc_projects").select("id,name,description,created_at,updated_at").order("created_at", { ascending: true }),
    client.from("gc_work_items").select("id,project_id,kind,title,body,status,source_type,source_label,confidence,verification_status,created_at,updated_at").order("created_at", { ascending: false }),
  ]);
  if (projectsResult.error) throw new Error("Lecture des projets GENESIS CORE impossible : " + projectsResult.error.message);
  if (entriesResult.error) throw new Error("Lecture des éléments Mio impossible : " + entriesResult.error.message);

  const projects: MioProjectRecord[] = (projectsResult.data ?? []).map(row => ({
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    createdAt: row.created_at,
  }));
  const entries: MioEntryRecord[] = (entriesResult.data ?? [])
    .filter(row => row.kind === "task" || row.kind === "note" || row.kind === "decision")
    .map(row => ({
      id: row.id,
      projectId: row.project_id,
      kind: row.kind,
      title: row.title,
      body: row.body ?? "",
      done: row.status === "done",
      createdAt: row.created_at,
      confidence: row.confidence,
      source: row.source_label ?? "",
      verification: row.verification_status,
    }));
  return { projects, entries, userId: auth.user.id };
}

/**
 * Non-destructive upload: upserts matching IDs and never deletes cloud rows.
 * Call only after the user has authenticated and explicitly chosen to sync.
 */
export async function saveMioWorkspaceToCloud(projects: MioProjectRecord[], entries: MioEntryRecord[]) {
  const client = requireClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) throw new Error("Connexion requise avant la synchronisation.");

  const projectRows = projects.map(project => ({
    id: project.id,
    owner_id: auth.user.id,
    name: project.name,
    description: project.description,
    created_at: project.createdAt,
  }));
  if (projectRows.length) {
    const { error } = await client.from("gc_projects").upsert(projectRows, { onConflict: "id" });
    if (error) throw new Error("Enregistrement des projets impossible : " + error.message);
  }

  const entryRows = entries.map(entry => ({
    id: entry.id,
    project_id: entry.projectId,
    kind: entry.kind,
    title: entry.title,
    body: entry.body,
    status: entry.done ? "done" : "open",
    source_type: "user_input",
    source_label: entry.source ?? "",
    confidence: entry.confidence ?? "unverified",
    verification_status: entry.verification ?? "to_check",
    created_at: entry.createdAt,
  }));
  if (entryRows.length) {
    const { error } = await client.from("gc_work_items").upsert(entryRows, { onConflict: "id" });
    if (error) throw new Error("Enregistrement des éléments Mio impossible : " + error.message);
  }
  return { projectsSaved: projectRows.length, entriesSaved: entryRows.length };
}
