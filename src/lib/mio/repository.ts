export type MioProjectRecord = { id: string; name: string; description: string; createdAt: string; updatedAt?: string | null };
export type MioEntryRecord = { id: string; projectId: string; kind: "task" | "note" | "decision"; title: string; body: string; done: boolean; createdAt: string; confidence?: "confirmed" | "probable" | "unverified"; source?: string; verification?: "verified" | "to_check" | "not_applicable"; decisionStatus?: "active" | "superseded"; updatedAt?: string | null };
export type MioTransferPreview = {
  projectsToCreate: string[]; projectsAlreadyPresent: string[]; projectConflicts: string[];
  entriesToCreate: string[]; entriesAlreadyPresent: string[]; entryConflicts: string[];
  entriesWithMissingProject: string[];
};

const projectVersionCache = new Map<string, string | null>();
const entryVersionCache = new Map<string, string | null>();

async function requestWorkspace<T>(method: "GET" | "POST" | "DELETE", options?: { mode?: "preview" | "transfer"; projects?: MioProjectRecord[]; entries?: MioEntryRecord[]; type?: "project" | "entry"; id?: string }): Promise<T> {
  const query = options?.mode ? "?mode=" + options.mode : options?.type && options.id ? "?type=" + options.type + "&id=" + encodeURIComponent(options.id) : "";
  const response = await fetch("/api/mio/workspace" + query, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: method === "POST" ? { "content-type": "application/json" } : undefined,
    body: method === "POST" ? JSON.stringify({ projects: options?.projects ?? [], entries: options?.entries ?? [] }) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Opération Mio impossible (" + response.status + ").");
  return result as T;
}

/** All project and task persistence now crosses the authenticated same-origin server API. */
export async function loadMioCloudWorkspace() {
  const result = await requestWorkspace<{ userId: string; projects: any[]; entries: any[]; hasCloudData: boolean }>("GET");
  projectVersionCache.clear(); entryVersionCache.clear();
  const projects: MioProjectRecord[] = result.projects.map(row => ({ id: row.id, name: row.name, description: row.description ?? "", createdAt: row.created_at, updatedAt: row.updated_at ?? null }));
  const entries: MioEntryRecord[] = result.entries.filter(row => row.kind === "task" || row.kind === "note" || row.kind === "decision").map(row => {
    const metadata = (row.metadata ?? {}) as Record<string, unknown>;
    return {
      id: row.id, projectId: row.project_id ?? "", kind: row.kind, title: row.title, body: row.content ?? "",
      done: row.status === "done" || row.status === "completed", createdAt: row.created_at,
      confidence: metadata.confidence === "confirmed" || metadata.confidence === "probable" || metadata.confidence === "unverified" ? metadata.confidence : "unverified",
      source: typeof metadata.source === "string" ? metadata.source : "",
      verification: metadata.verification === "verified" || metadata.verification === "not_applicable" || metadata.verification === "to_check" ? metadata.verification : "to_check",
      decisionStatus: metadata.decisionStatus === "superseded" ? "superseded" : "active", updatedAt: row.updated_at ?? null,
    };
  });
  for (const row of projects) projectVersionCache.set(row.id, row.updatedAt ?? null);
  for (const row of entries) entryVersionCache.set(row.id, row.updatedAt ?? null);
  return { projects, entries, userId: result.userId, hasCloudData: result.hasCloudData };
}

export async function previewMioWorkspaceTransfer(projects: MioProjectRecord[], entries: MioEntryRecord[]) {
  return requestWorkspace<MioTransferPreview>("POST", { mode: "preview", projects, entries });
}

export async function transferMioWorkspaceWithoutOverwrite(projects: MioProjectRecord[], entries: MioEntryRecord[]) {
  return requestWorkspace<{
    projectsSaved: number; entriesSaved: number; projectsAlreadyPresent: number; entriesAlreadyPresent: number;
    projectConflicts: number; entryConflicts: number; entriesWithMissingProject: number; verified: boolean; activityLogged: boolean;
  }>("POST", { mode: "transfer", projects, entries });
}

let workspaceSaveQueue: Promise<unknown> = Promise.resolve();

/** Server-side owner checks and compare-and-set updates prevent stale browser snapshots from overwriting newer rows. */
export function saveMioWorkspaceToCloud(projects: MioProjectRecord[], entries: MioEntryRecord[]) {
  const save = async () => {
    const payloadProjects = projects.map(row => ({ ...row, updatedAt: projectVersionCache.get(row.id) ?? row.updatedAt ?? null }));
    const payloadEntries = entries.map(row => ({ ...row, updatedAt: entryVersionCache.get(row.id) ?? row.updatedAt ?? null }));
    const result = await requestWorkspace<{ projectsSaved: number; entriesSaved: number; activityLogged: boolean; concurrency: "server_compare_and_set"; projectVersions: Record<string, string | null>; entryVersions: Record<string, string | null> }>("POST", { projects: payloadProjects, entries: payloadEntries });
    for (const [id, version] of Object.entries(result.projectVersions)) projectVersionCache.set(id, version);
    for (const [id, version] of Object.entries(result.entryVersions)) entryVersionCache.set(id, version);
    return result;
  };
  const queued = workspaceSaveQueue.then(save, save);
  workspaceSaveQueue = queued.then(() => undefined, () => undefined);
  return queued;
}

export async function deleteMioCloudEntry(id: string) {
  await requestWorkspace<{ deleted: boolean }>("DELETE", { type: "entry", id });
}

export async function deleteMioCloudProject(id: string) {
  await requestWorkspace<{ deleted: boolean }>("DELETE", { type: "project", id });
}
