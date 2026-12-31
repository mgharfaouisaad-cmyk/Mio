/**
 * Restore chronological display order for a descending, bounded database result
 * and reconcile user delivery state from durable assistant replies.
 *
 * Input is expected to be the newest-first page returned by the database query.
 * The function never mutates the caller's array or message metadata.
 */
export function reconcileMioConversationHistory(newestFirstMessages) {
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
    if (message?.role !== "user" || !answeredUserMessageIds.has(message.id)) return message;
    const metadata = message.metadata && typeof message.metadata === "object" && !Array.isArray(message.metadata)
      ? message.metadata
      : {};
    if (metadata.delivery_status === "completed") return message;
    return { ...message, metadata: { ...metadata, delivery_status: "completed" } };
  });
}
