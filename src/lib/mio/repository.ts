import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { mioEntryFingerprint, mioProjectFingerprint, nextMioUpdatedAt } from "@/lib/mio/sync-version.mjs";

export type MioProjectRecord = { id: string; name: string; description: string; createdAt: string };
export type MioEntryRecord = { id: string; projectId: string; kind: "task" | "note" | "decision"; title: string; body: string; done: boolean; createdAt: string; confidence?: "confirmed" | "probable" | "unverified"; source?: string; verification?: "verified" | "to_check" | "not_applicable"; decisionStatus?: "active" | "superseded" };
const projectVersionCache = new Map<string, string | null>();
const projectSnapshotCache = new Map<string, string>();
const entryVersionCache = new Map<string, string | null>();
const entrySnapshotCache = new Map<string, string>();
const entryProjectCache = new Map<string, string | null>();
let workspaceSaveQueue: Promise<unknown> = Promise.resolve();

function versionKey(ownerId: string, id: string) { return ownerId + "/" + id; }

function clearVersionCacheForOwner(ownerId: string) {
  const prefix = ownerId + "/";
  for (const key of projectVersionCache.keys()) if (key.startsWith(prefix)) projectVersionCache.delete(key);
  for (const key of projectSnapshotCache.keys()) if (key.startsWith(prefix)) projectSnapshotCache.delete(key);
  for (const key of entryVersionCache.keys()) if (key.startsWith(prefix)) entryVersionCache.delete(key);
  for (const key of entrySnapshotCache.keys()) if (key.startsWith(prefix)) entrySnapshotCache.delete(key);
  for (const key of entryProjectCache.keys()) if (key.startsWith(prefix)) entryProjectCache.delete(key);
}

export type MioTransferPreview = {
  projectsToCreate: string[];
  projectsAlreadyPresent: string[];
  projectConflicts: string[];
  entriesToCreate: string[];
  entriesAlreadyPresent: string[];
  entryConflicts: string[];
  entriesWithMissingProject: string[];
};

function requireClient() {
  const client = getSupabaseBrowserClient();
  if (!client) throw new Error("Backend Mio non configuré.");
  return client;
}

async function requireUser() {
  const client = requireClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Connexion requise pour accéder à la mémoire cloud.");
  return { client, user: data.user };
}

/** Reads only the authenticated owner's records; RLS remains the final access boundary. */
export async function loadMioCloudWorkspace() {
  const { client, user } = await requireUser();
  const db = client.schema("mio");
  const [projectsResult, entriesResult, dossiersResult, memoriesResult, sourcesResult, documentsResult, activityResult] = await Promise.all([
    db.from("projects").select("id,name,description,status,created_at,updated_at").eq("owner_id", user.id).order("created_at", { ascending: true }),
    db.from("work_items").select("id,project_id,kind,title,content,status,priority,metadata,created_at,updated_at").eq("owner_id", user.id).order("created_at", { ascending: false }),
    db.from("dossiers").select("id").eq("owner_id", user.id).limit(1),
    db.from("memories").select("id").eq("owner_id", user.id).limit(1),
    db.from("sources").select("id").eq("owner_id", user.id).limit(1),
    db.from("documents").select("id").eq("owner_id", user.id).limit(1),
    db.from("activity").select("id").eq("owner_id", user.id).limit(1),
  ]);
  for (const [label, result] of [
    ["projets", projectsResult], ["éléments", entriesResult], ["dossiers", dossiersResult],
    ["mémoires", memoriesResult], ["sources", sourcesResult], ["documents", documentsResult], ["activité", activityResult],
  ] as const) {
    if (result.error) throw new Error("Lecture de la mémoire Mio (" + label + ") impossible : " + result.error.message);
  }
  clearVersionCacheForOwner(user.id);
  for (const row of projectsResult.data ?? []) {
    projectVersionCache.set(versionKey(user.id, row.id), row.updated_at ?? null);
    projectSnapshotCache.set(versionKey(user.id, row.id), mioProjectFingerprint(row));
  }
  for (const row of entriesResult.data ?? []) {
    const key = versionKey(user.id, row.id);
    entryVersionCache.set(key, row.updated_at ?? null);
    entrySnapshotCache.set(key, mioEntryFingerprint(row));
    entryProjectCache.set(key, row.project_id ?? null);
  }
  const projects: MioProjectRecord[] = (projectsResult.data ?? []).map((row: any) => ({ id: row.id, name: row.name, description: row.description ?? "", createdAt: row.created_at }));
  const entries: MioEntryRecord[] = (entriesResult.data ?? []).filter((row: any) => row.kind === "task" || row.kind === "note" || row.kind === "decision").map((row: any) => {
    const metadata = (row.metadata ?? {}) as Record<string, unknown>;
    return { id: row.id, projectId: row.project_id ?? "", kind: row.kind, title: row.title, body: row.content ?? "", done: row.status === "done" || row.status === "completed", createdAt: row.created_at, confidence: metadata.confidence === "confirmed" || metadata.confidence === "probable" || metadata.confidence === "unverified" ? metadata.confidence : "unverified", source: typeof metadata.source === "string" ? metadata.source : "", verification: metadata.verification === "verified" || metadata.verification === "not_applicable" || metadata.verification === "to_check" ? metadata.verification : "to_check", decisionStatus: metadata.decisionStatus === "superseded" ? "superseded" : "active" };
  });
  const hasCloudData = Boolean(
    projectsResult.data?.length || entriesResult.data?.length || dossiersResult.data?.length ||
    memoriesResult.data?.length || sourcesResult.data?.length || documentsResult.data?.length || activityResult.data?.length
  );
  return { projects, entries, userId: user.id, hasCloudData };
}

function sameProject(local: MioProjectRecord, cloud: any) {
  return local.name === cloud.name && local.description === (cloud.description ?? "");
}
function sameEntry(local: MioEntryRecord, cloud: any) {
  const metadata = (cloud.metadata ?? {}) as Record<string, unknown>;
  const expectedStatus = local.done ? "completed" : "open";
  return local.projectId === (cloud.project_id ?? "") && local.kind === cloud.kind &&
    local.title === cloud.title && local.body === (cloud.content ?? "") &&
    expectedStatus === cloud.status &&
    (local.confidence ?? "unverified") === (metadata.confidence ?? "unverified") &&
    (local.source ?? "") === (metadata.source ?? "") &&
    (local.verification ?? "to_check") === (metadata.verification ?? "to_check") &&
    (local.kind !== "decision" || (local.decisionStatus ?? "active") === (metadata.decisionStatus ?? "active"));
}

/** Compares local rows with cloud rows without writing anything. */
export async function previewMioWorkspaceTransfer(projects: MioProjectRecord[], entries: MioEntryRecord[]): Promise<MioTransferPreview> {
  const { client, user } = await requireUser();
  const db = client.schema("mio");
  const [p, e] = await Promise.all([
    db.from("projects").select("id,name,description").eq("owner_id", user.id),
    db.from("work_items").select("id,project_id,kind,title,content,status,metadata").eq("owner_id", user.id),
  ]);
  if (p.error) throw new Error("Comparaison des projets impossible : " + p.error.message);
  if (e.error) throw new Error("Comparaison des éléments impossible : " + e.error.message);
  const projectMap = new Map((p.data ?? []).map((row: any) => [row.id, row]));
  const entryMap = new Map((e.data ?? []).map((row: any) => [row.id, row]));
  const preview: MioTransferPreview = {
    projectsToCreate: [], projectsAlreadyPresent: [], projectConflicts: [],
    entriesToCreate: [], entriesAlreadyPresent: [], entryConflicts: [], entriesWithMissingProject: [],
  };
  for (const project of projects) {
    const cloud = projectMap.get(project.id);
    if (!cloud) preview.projectsToCreate.push(project.id);
    else if (sameProject(project, cloud)) preview.projectsAlreadyPresent.push(project.id);
    else preview.projectConflicts.push(project.id);
  }
  const usableProjectIds = new Set([...projectMap.keys(), ...preview.projectsToCreate]);
  const conflictingProjectIds = new Set(preview.projectConflicts);
  for (const entry of entries) {
    if (!usableProjectIds.has(entry.projectId) || conflictingProjectIds.has(entry.projectId)) {
      preview.entriesWithMissingProject.push(entry.id);
      continue;
    }
    const cloud = entryMap.get(entry.id);
    if (!cloud) preview.entriesToCreate.push(entry.id);
    else if (sameEntry(entry, cloud)) preview.entriesAlreadyPresent.push(entry.id);
    else preview.entryConflicts.push(entry.id);
  }
  return preview;
}

/**
 * Explicit, insert-only transfer. Existing rows are never updated or deleted.
 * Re-running is safe: identical rows are skipped; differing IDs are reported as conflicts.
 */
export async function transferMioWorkspaceWithoutOverwrite(projects: MioProjectRecord[], entries: MioEntryRecord[]) {
  const { client, user } = await requireUser();
  const db = client.schema("mio");
  const preview = await previewMioWorkspaceTransfer(projects, entries);
  const projectById = new Map(projects.map(row => [row.id, row]));
  const entryById = new Map(entries.map(row => [row.id, row]));

  const projectRows = preview.projectsToCreate.map(id => {
    const row = projectById.get(id)!;
    return { id: row.id, owner_id: user.id, name: row.name, description: row.description, status: "active", created_at: row.createdAt };
  });
  if (projectRows.length) {
    const { error } = await db.from("projects").insert(projectRows);
    if (error) throw new Error("Transfert des projets interrompu sans écrasement : " + error.message);
  }

  const entryRows = preview.entriesToCreate.map(id => {
    const row = entryById.get(id)!;
    return { id: row.id, owner_id: user.id, project_id: row.projectId, kind: row.kind, title: row.title, content: row.body, status: row.done ? "completed" : "open", priority: 3, metadata: { confidence: row.confidence ?? "unverified", source: row.source ?? "", verification: row.verification ?? "to_check", decisionStatus: row.kind === "decision" ? (row.decisionStatus ?? "active") : null }, created_at: row.createdAt };
  });
  if (entryRows.length) {
    const { error } = await db.from("work_items").insert(entryRows);
    if (error) throw new Error("Transfert des éléments interrompu sans écrasement : " + error.message);
  }

  const verification = await loadMioCloudWorkspace();
  const verifiedProjects = new Map(verification.projects.map(row => [row.id, row]));
  const verifiedEntries = new Map(verification.entries.map(row => [row.id, row]));
  const conflictedProjectIds = new Set(preview.projectConflicts);
  const conflictedEntryIds = new Set(preview.entryConflicts);
  const unverifiedProjects = projects.filter(local => !conflictedProjectIds.has(local.id) && (
    !verifiedProjects.has(local.id) ||
    !sameProject(local, { name: verifiedProjects.get(local.id)!.name, description: verifiedProjects.get(local.id)!.description })
  )).map(row => row.id);
  const unverifiedEntries = entries.filter(local =>
    !conflictedEntryIds.has(local.id) &&
    !preview.entriesWithMissingProject.includes(local.id) &&
    (!verifiedEntries.has(local.id) || (() => {
      const cloud = verifiedEntries.get(local.id)!;
      return local.projectId !== cloud.projectId || local.kind !== cloud.kind ||
        local.title !== cloud.title || local.body !== cloud.body ||
        local.done !== cloud.done ||
        (local.confidence ?? "unverified") !== (cloud.confidence ?? "unverified") ||
        (local.source ?? "") !== (cloud.source ?? "") ||
        (local.verification ?? "to_check") !== (cloud.verification ?? "to_check") ||
        (local.kind === "decision" && (local.decisionStatus ?? "active") !== (cloud.decisionStatus ?? "active"));
    })())
  ).map(row => row.id);
  if (unverifiedProjects.length || unverifiedEntries.length) {
    throw new Error("Vérification après transfert incomplète. Les données locales sont conservées ; relancer la comparaison avant toute nouvelle tentative.");
  }

  const { error: activityError } = await db.from("activity").insert({
    owner_id: user.id, project_id: null, entity_type: "system", entity_id: null,
    action: "workspace_transfer_verified",
    details: { projects_inserted: projectRows.length, entries_inserted: entryRows.length, project_conflicts: preview.projectConflicts.length, entry_conflicts: preview.entryConflicts.length },
  });
  return {
    projectsSaved: projectRows.length,
    entriesSaved: entryRows.length,
    projectsAlreadyPresent: preview.projectsAlreadyPresent.length,
    entriesAlreadyPresent: preview.entriesAlreadyPresent.length,
    projectConflicts: preview.projectConflicts.length,
    entryConflicts: preview.entryConflicts.length,
    entriesWithMissingProject: preview.entriesWithMissingProject.length,
    verified: true,
    activityLogged: !activityError,
  };
}

/** Per-record optimistic concurrency. This prevents stale devices from silently overwriting newer rows. */
export function saveMioWorkspaceToCloud(projects: MioProjectRecord[], entries: MioEntryRecord[]) {
  const save = async () => {
    const { client, user } = await requireUser();
    const db = client.schema("mio");
    let projectsSaved = 0;
    let entriesSaved = 0;

    for (const project of projects) {
      const key = versionKey(user.id, project.id);
      const expectedVersion = projectVersionCache.get(key);
      const updatedAt = nextMioUpdatedAt(expectedVersion ?? null);
      const nextSnapshot = mioProjectFingerprint({ name: project.name, description: project.description, status: "active" });
      if (projectVersionCache.has(key)) {
        if (projectSnapshotCache.get(key) === nextSnapshot) continue;
        let query = db.from("projects").update({
          name: project.name, description: project.description, status: "active", updated_at: updatedAt,
        }).eq("id", project.id).eq("owner_id", user.id);
        query = expectedVersion ? query.eq("updated_at", expectedVersion) : query.is("updated_at", null);
        const { data, error } = await query.select("id,updated_at").maybeSingle();
        if (error) throw new Error("Enregistrement du projet impossible : " + error.message);
        if (!data) throw new Error("Conflit de synchronisation sur le projet « " + project.name + " ». Une version plus récente existe ou le projet a été supprimé. Recharge la mémoire cloud avant de réessayer.");
        projectVersionCache.set(key, data.updated_at ?? updatedAt);
        projectSnapshotCache.set(key, nextSnapshot);
      } else {
        const { data, error } = await db.from("projects").insert({
          id: project.id, owner_id: user.id, name: project.name, description: project.description,
          status: "active", created_at: project.createdAt, updated_at: updatedAt,
        }).select("id,updated_at").single();
        if (error) {
          if (error.code === "23505") throw new Error("Conflit de synchronisation : un projet portant cet identifiant existe déjà. Recharge la mémoire cloud.");
          throw new Error("Création du projet impossible : " + error.message);
        }
        projectVersionCache.set(key, data.updated_at ?? updatedAt);
        projectSnapshotCache.set(key, nextSnapshot);
      }
      projectsSaved += 1;
    }

    for (const entry of entries) {
      const key = versionKey(user.id, entry.id);
      const expectedVersion = entryVersionCache.get(key);
      const updatedAt = nextMioUpdatedAt(expectedVersion ?? null);
      const values = {
        project_id: entry.projectId || null, kind: entry.kind, title: entry.title, content: entry.body,
        status: entry.done ? "completed" : "open", priority: 3,
        metadata: {
          confidence: entry.confidence ?? "unverified", source: entry.source ?? "",
          verification: entry.verification ?? "to_check",
          decisionStatus: entry.kind === "decision" ? (entry.decisionStatus ?? "active") : null,
        },
        updated_at: updatedAt,
      };
      const nextSnapshot = mioEntryFingerprint(values);
      if (entryVersionCache.has(key)) {
        if (entrySnapshotCache.get(key) === nextSnapshot) continue;
        let query = db.from("work_items").update(values).eq("id", entry.id).eq("owner_id", user.id);
        query = expectedVersion ? query.eq("updated_at", expectedVersion) : query.is("updated_at", null);
        const { data, error } = await query.select("id,updated_at").maybeSingle();
        if (error) throw new Error("Enregistrement de l'élément impossible : " + error.message);
        if (!data) throw new Error("Conflit de synchronisation sur « " + entry.title + " ». Une version plus récente existe ou l'élément a été supprimé. Recharge la mémoire cloud avant de réessayer.");
        entryVersionCache.set(key, data.updated_at ?? updatedAt);
        entrySnapshotCache.set(key, nextSnapshot);
        entryProjectCache.set(key, entry.projectId || null);
      } else {
        const { data, error } = await db.from("work_items").insert({
          id: entry.id, owner_id: user.id, ...values, created_at: entry.createdAt,
        }).select("id,updated_at").single();
        if (error) {
          if (error.code === "23505") throw new Error("Conflit de synchronisation : un élément portant cet identifiant existe déjà. Recharge la mémoire cloud.");
          throw new Error("Création de l'élément impossible : " + error.message);
        }
        entryVersionCache.set(key, data.updated_at ?? updatedAt);
        entrySnapshotCache.set(key, nextSnapshot);
        entryProjectCache.set(key, entry.projectId || null);
      }
      entriesSaved += 1;
    }

    const { error: activityError } = await db.from("activity").insert({
      owner_id: user.id, project_id: null, entity_type: "system", entity_id: null,
      action: "workspace_synced", details: { projects: projectsSaved, work_items: entriesSaved, concurrency: "optimistic_per_record" },
    });
    return { projectsSaved, entriesSaved, activityLogged: !activityError, concurrency: "optimistic_per_record" as const };
  };

  const queued = workspaceSaveQueue.then(save, save);
  workspaceSaveQueue = queued.then(() => undefined, () => undefined);
  return queued;
}

export async function deleteMioCloudEntry(id: string) {
  const { client, user } = await requireUser();
  const db = client.schema("mio");
  const { data: row, error: readError } = await db.from("work_items").select("project_id,title").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (readError) throw new Error("Lecture de l’élément impossible : " + readError.message);
  if (!row) throw new Error("Élément introuvable ou accès refusé.");
  const { error } = await db.from("work_items").delete().eq("id", id).eq("owner_id", user.id);
  if (error) throw new Error("Suppression cloud impossible : " + error.message);
  const deletedKey = versionKey(user.id, id);
  entryVersionCache.delete(deletedKey); entrySnapshotCache.delete(deletedKey); entryProjectCache.delete(deletedKey);
  const { error: activityError } = await db.from("activity").insert({ owner_id: user.id, project_id: row.project_id, entity_type: "work_item", entity_id: id, action: "delete", details: { title: row.title } });
  if (activityError) console.warn("Mio activity log:", activityError.message);
}

export async function deleteMioCloudProject(id: string) {
  const { client, user } = await requireUser();
  const db = client.schema("mio");
  const { data: row, error: readError } = await db.from("projects").select("name").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (readError) throw new Error("Lecture du projet impossible : " + readError.message);
  if (!row) throw new Error("Projet introuvable ou accès refusé.");
  const { error: entriesError } = await db.from("work_items").delete().eq("project_id", id).eq("owner_id", user.id);
  if (entriesError) throw new Error("Suppression des éléments du projet impossible : " + entriesError.message);
  const { error } = await db.from("projects").delete().eq("id", id).eq("owner_id", user.id);
  if (error) throw new Error("Suppression du projet cloud impossible : " + error.message);
  projectVersionCache.delete(versionKey(user.id, id));
  projectSnapshotCache.delete(versionKey(user.id, id));
  for (const [key, projectId] of entryProjectCache) {
    if (projectId === id) { entryProjectCache.delete(key); entryVersionCache.delete(key); entrySnapshotCache.delete(key); }
  }
  const { error: activityError } = await db.from("activity").insert({ owner_id: user.id, project_id: null, entity_type: "project", entity_id: id, action: "delete", details: { name: row.name } });
  if (activityError) console.warn("Mio activity log:", activityError.message);
}
