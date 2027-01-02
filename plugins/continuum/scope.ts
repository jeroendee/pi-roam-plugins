import type { PersonId } from "@earendil-works/pi-roam/v1";
import {
  conversationKey,
  inputAuthor,
  inputChat,
  INPUT_ENTRY,
  saidParts,
  type ConversationKey,
} from "@earendil-works/pi-roam/v1/harness";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/worker";

// Match Pi's committed message text, not the whole model context or entry data.
export function visible(entry: EntryRecord) {
  const message = entry.model?.[0];
  if (!message || (message.role !== "user" && message.role !== "assistant")) return;
  if (
    message.role === "user"
      ? entry.kind !== INPUT_ENTRY && entry.kind !== "pi.user"
      : entry.kind !== "pi.assistant"
  )
    return;
  const parts =
    message.role === "user" && entry.kind === INPUT_ENTRY && typeof message.content !== "string"
      ? saidParts(message.content, entry)
      : message.content;
  const text =
    typeof parts === "string"
      ? parts
      : parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n\n");
  if (text.trim()) return { entry: entry.id, role: message.role, at: message.timestamp, text };
}

// Walk the raw chronological records, never just the visible messages. A page
// cut may hide a co-sender. Only a known start or a completed response opens
// a clean turn. Continue through tools only with a matched call/result chain.
export function scoped(
  rows: readonly EntryRecord[],
  conversation: ConversationKey,
  owner: PersonId,
  fromStart: boolean,
) {
  type Item = NonNullable<ReturnType<typeof visible>> & { provenance: "owner" | "assistant-reply" };
  const result: Item[] = [];
  let turn: "clean" | "owner" | "blocked" = fromStart ? "clean" : "blocked";
  const pending = new Set<string>();
  for (const row of rows) {
    if (conversationKey(row.conversationId) !== conversation) {
      turn = "blocked";
      continue;
    }
    const message = row.model?.length === 1 ? row.model[0] : undefined;
    if (row.kind === "pi.system" && message?.role === "system") continue;
    if (
      turn === "owner" &&
      row.kind === "pi.tool-result" &&
      message?.role === "toolResult" &&
      pending.delete(message.toolCallId)
    )
      continue;
    if (pending.size) {
      turn = "blocked";
      pending.clear();
    }
    if (row.kind === "pi.assistant" && message?.role === "assistant") {
      if (turn === "owner") {
        const item = visible(row);
        if (item) result.push({ ...item, provenance: "assistant-reply" });
      }
      if (turn === "owner" && message.stopReason === "toolUse") {
        const calls = message.content.filter((p) => p.type === "toolCall");
        for (const call of calls) if (call.id) pending.add(call.id);
        if (!calls.length || calls.length !== pending.size) turn = "blocked";
      } else turn = message.stopReason === "stop" ? "clean" : "blocked";
      continue;
    }
    if (row.kind === INPUT_ENTRY && row.data && message?.role === "user") {
      const author = inputAuthor(row);
      if (author?.kind === "person" && author.person === owner) {
        const item = visible(row);
        if (item) result.push({ ...item, provenance: "owner" });
        // A digest can carry other people's words even with one sender.
        turn = turn !== "blocked" && item && !inputChat(row) ? "owner" : "blocked";
        continue;
      }
    }
    turn = "blocked";
  }
  return result;
}
