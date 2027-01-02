export type LegacyWorkspaceProject = { id: string; name: string; description: string; createdAt: string };
export type LegacyWorkspaceEntry = { id: string; projectId: string; kind: "task" | "note" | "decision"; title: string; body: string; done: boolean; createdAt: string; confidence?: "confirmed" | "probable" | "unverified"; source?: string; verification?: "verified" | "to_check" | "not_applicable"; decisionStatus?: "active" | "superseded" };
export type LegacyWorkspaceSnapshot = { id: string; capturedAt: string; workspaceRaw: string; claimedBy: string | null; projects: LegacyWorkspaceProject[]; entries: LegacyWorkspaceEntry[] };
export function appendLegacyWorkspaceSnapshot(archiveRaw: string | null, workspaceRaw: string, capturedAt: string): string | null;
export function parseLegacyWorkspaceArchive(archiveRaw: string | null, ownerId: string): LegacyWorkspaceSnapshot[];
export function claimLegacyWorkspaceSnapshot(archiveRaw: string | null, workspaceRaw: string, ownerId: string, claimedAt: string): string | null;
