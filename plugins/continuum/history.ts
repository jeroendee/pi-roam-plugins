import { type Context, type Ctx, type PiRoamPrincipal, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey, INPUT_ENTRY, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/worker";
import type { SearchHit } from "@earendil-works/pi-roam/v1/search";
import type { Explore } from "./recall.ts";
import { passage } from "./discovery.ts";
import { clip, quote } from "./episodes.ts";

export type Anchor = Pick<SearchHit, "session" | "conversation" | "entry" | "role" | "messageAt">;
export type Reader = (anchor: Anchor, request: Explore, context: Context) => Promise<string[]>;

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

export function link({ session, conversation, entry }: Anchor) {
  return `/at/w/${session}/-/~c/${conversation}/~entry/${entry}?app=pi.coding.app`;
}

export async function inspect(anchor: Anchor, request: Explore, ctx: Ctx<PiRoamPrincipal>) {
  const { session, conversation, entry } = anchor;
  const feed = await ctx.get(AgentConversation, { session, conversation });
  try {
    const read = withTicks(feed, "read");
    if (!read) throw new Error("Unavailable");
    const page = async (direction: "ascending" | "descending", limit: number, bound?: typeof entry) => {
      const range =
        bound === undefined ? {} : direction === "ascending" ? { minEntry: bound } : { maxEntry: bound };
      const rows = await read.entries({ ...range, order: direction, limit }, ctx);
      return (rows.items as EntryRecord[]).flatMap((row) => {
        if (conversationKey(row.conversationId) !== conversation) return [];
        const item = visible(row);
        return item ? [item] : [];
      });
    };
    const earlier = await page("descending", request.mode === "around" ? 32 : 1, entry);
    const focus = earlier.at(-1);
    if (!focus || focus.entry !== entry || focus.role !== anchor.role || focus.at !== anchor.messageAt)
      throw new Error("Missing");
    const excerpt = (row: typeof focus) => ({
      entry: row.entry,
      role: row.role,
      at: row.at,
      text: clip(row.text, 420),
      href: link({ ...anchor, entry: row.entry }),
    });
    let content;
    if (request.mode === "session") {
      const first = await page("ascending", 40);
      const last = await page("descending", 40);
      content = {
        sample: "First and last visible messages within two 40-record windows, not a summary",
        messages: [
          ...new Map(
            [...first.slice(0, 3), ...last.slice(-3)].map((row) => [row.entry, excerpt(row)]),
          ).values(),
        ],
      };
    } else if (request.mode === "around") {
      const later = await page("ascending", 32, entry);
      content = {
        sample: "Up to two messages per side within 32 records each way",
        messages: [...earlier.slice(-3), ...later.filter((row) => row.entry > entry).slice(0, 2)].map(
          excerpt,
        ),
      };
    } else if (request.mode === "passage") {
      content = {
        role: focus.role,
        at: focus.at,
        ...passage(focus.text, request.query!.trim(), request.offset ?? 0),
      };
    } else if (request.mode === "cite") {
      content = { role: focus.role, at: focus.at };
    } else {
      const offset = request.offset ?? 0;
      if (offset >= focus.text.length) throw new Error("Invalid offset");
      let end = offset + 4800;
      if (/[\uD800-\uDBFF]/.test(focus.text.charAt(end - 1))) end--;
      content = {
        role: focus.role,
        at: focus.at,
        offset,
        text: focus.text.slice(offset, end),
        next: end < focus.text.length ? end : null,
      };
    }
    if (feed.state.value.kind !== "live" || !withTicks(feed, "read")) throw new Error("Access changed");
    return [quote({ historical: true, session, conversation, entry, href: link(anchor), ...content })];
  } finally {
    feed.release();
  }
}
