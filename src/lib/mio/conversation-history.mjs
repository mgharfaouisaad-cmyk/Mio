/**
 * Restore chronological display order for a descending, bounded database result
 * and reconcile user delivery state from durable assistant replies.
 *
 * Pending turns older than the server's 45-second provider timeout plus a safety
 * margin are reported as interrupted. This is a read-time diagnosis only: it does
 * not mutate the database or automatically repeat a potentially billable request.
 */
const STALE_ASSISTANT_REQUEST_MS = 120_000;

export function reconcileMioConversationHistory(newestFirstMessages, nowMs = Date.now()) {
  const rows = [...(newestFirstMessages ?? [])].reverse();
  const answeredUserMessageIds = new Set(
    rows
      .filter(message => message?.role === "assistant"
        && message.metadata
        && typeof message.metadata === "object"
        && !Array.isArray(message.metadata)
        && typeof message.metadata.in_reply_to_message_id === "string")
      .map(message => message.metadata.in_reply_to_message_id)
  );

  return rows.map(message => {
    if (message?.role !== "user") return message;
    const metadata = message.metadata && typeof message.metadata === "object" && !Array.isArray(message.metadata)
      ? message.metadata
      : {};
    if (answeredUserMessageIds.has(message.id)) {
      if (metadata.delivery_status === "completed") return message;
      return { ...message, metadata: { ...metadata, delivery_status: "completed" } };
    }

    const createdAt = typeof message.created_at === "string" ? Date.parse(message.created_at) : NaN;
    const isStalePending = metadata.delivery_status === "awaiting_assistant"
      && Number.isFinite(createdAt)
      && nowMs - createdAt >= STALE_ASSISTANT_REQUEST_MS;
    if (!isStalePending) return message;
    return {
      ...message,
      metadata: {
        ...metadata,
        delivery_status: "failed",
        failure_reason: "Traitement interrompu : aucune réponse durable n'a été enregistrée. Vérifie l'historique avant de renvoyer la demande.",
      },
    };
  });
}
