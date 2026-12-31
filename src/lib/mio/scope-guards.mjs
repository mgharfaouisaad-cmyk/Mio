/** Project-boundary checks for optional links in Mio's knowledge workspace. */
export function isMioDossierLinkAllowed(dossierProjectId, selectedProjectId) {
  return typeof selectedProjectId === "string" && selectedProjectId.length > 0
    && dossierProjectId === selectedProjectId;
}

/** A project can cite its own or account-level sources; an unscoped record can cite only unscoped sources. */
export function isMioSourceLinkAllowed(sourceProjectId, selectedProjectId) {
  if (!selectedProjectId) return sourceProjectId === null || sourceProjectId === undefined;
  return sourceProjectId === null || sourceProjectId === undefined || sourceProjectId === selectedProjectId;
}

/** Prevent idempotent request replay from crossing Mio conversation/project boundaries. */
export function isMioConversationReplayAllowed(existingConversationId, existingProjectId, requestedConversationId, requestedProjectId) {
  if ((existingProjectId ?? null) !== (requestedProjectId ?? null)) return false;
  if (requestedConversationId && existingConversationId !== requestedConversationId) return false;
  return true;
}
