const isRecord = value => Boolean(value && typeof value === "object" && !Array.isArray(value));

function readWorkspace(raw) {
  try {
    const workspace = JSON.parse(raw);
    if (!isRecord(workspace) || !Array.isArray(workspace.projects) || !Array.isArray(workspace.entries)) return null;
    const projects = workspace.projects.filter(item => isRecord(item)
      && typeof item.id === "string" && typeof item.name === "string"
      && typeof item.description === "string" && typeof item.createdAt === "string");
    const entries = workspace.entries.filter(item => isRecord(item)
      && typeof item.id === "string" && typeof item.projectId === "string"
      && ["task", "note", "decision"].includes(item.kind)
      && typeof item.title === "string" && typeof item.body === "string"
      && typeof item.done === "boolean" && typeof item.createdAt === "string");
    // Never silently discard malformed rows from a recovery archive.
    if (projects.length !== workspace.projects.length || entries.length !== workspace.entries.length) return null;
    return { projects, entries };
  } catch {
    return null;
  }
}

function readArchive(archiveRaw) {
  if (!archiveRaw) return [];
  try {
    const archive = JSON.parse(archiveRaw);
    if (isRecord(archive) && Array.isArray(archive.snapshots)) {
      return archive.snapshots.filter(item => isRecord(item)
        && typeof item.capturedAt === "string" && typeof item.workspace === "string")
        .map(item => ({ ...item }));
    }
    // Backward compatibility with the first quarantine format (a raw workspace).
    if (isRecord(archive) && Array.isArray(archive.projects) && Array.isArray(archive.entries)) {
      return [{ capturedAt: "legacy", workspace: archiveRaw }];
    }
    return [];
  } catch {
    return null;
  }
}

export function appendLegacyWorkspaceSnapshot(archiveRaw, workspaceRaw, capturedAt) {
  if (typeof workspaceRaw !== "string" || !workspaceRaw) return null;
  const snapshots = readArchive(archiveRaw);
  if (snapshots === null) return null;
  if (snapshots.some(snapshot => snapshot.workspace === workspaceRaw)) return null;
  snapshots.push({ capturedAt, workspace: workspaceRaw });
  return JSON.stringify({ version: 1, snapshots: snapshots.slice(-10) });
}

export function parseLegacyWorkspaceArchive(archiveRaw, ownerId) {
  if (typeof ownerId !== "string" || !ownerId) return [];
  const snapshots = readArchive(archiveRaw);
  if (!snapshots) return [];
  return snapshots.flatMap((snapshot, index) => {
    if (typeof snapshot.claimedBy === "string") return [];
    const workspace = readWorkspace(snapshot.workspace);
    if (!workspace) return [];
    return [{
      id: String(index) + ":" + snapshot.capturedAt,
      capturedAt: snapshot.capturedAt,
      workspaceRaw: snapshot.workspace,
      claimedBy: typeof snapshot.claimedBy === "string" ? snapshot.claimedBy : null,
      projects: workspace.projects,
      entries: workspace.entries,
    }];
  });
}

export function claimLegacyWorkspaceSnapshot(archiveRaw, workspaceRaw, ownerId, claimedAt) {
  if (typeof ownerId !== "string" || !ownerId || typeof workspaceRaw !== "string") return null;
  const snapshots = readArchive(archiveRaw);
  if (!snapshots) return null;
  const index = snapshots.findIndex(snapshot => snapshot.workspace === workspaceRaw);
  if (index < 0) return null;
  const currentClaim = snapshots[index].claimedBy;
  if (typeof currentClaim === "string") return null;
  snapshots[index] = { ...snapshots[index], claimedBy: ownerId, claimedAt };
  return JSON.stringify({ version: 1, snapshots });
}
