import {
  type PersonId,
  type Context,
  type Ctx,
  type PiRoamPrincipal,
  withTicks,
} from "@earendil-works/pi-roam/v1";
import { scoped } from "./scope.ts";
export { visible } from "./scope.ts";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/worker";
import type { SearchHit } from "@earendil-works/pi-roam/v1/search";
import type { Explore } from "./recall.ts";
import { passage } from "./discovery.ts";
import { clip, quote } from "./episodes.ts";

export type Anchor = Pick<SearchHit, "session" | "conversation" | "entry" | "role" | "messageAt">;
export type Reader = (anchor: Anchor, request: Explore, context: Context) => Promise<string[]>;

export function link({ session, conversation, entry }: Anchor) {
  return `/at/w/${session}/-/~c/${conversation}/~entry/${entry}?app=pi.coding.app`;
}

type Window = { rows: EntryRecord[]; fromStart: boolean };
type Page = (
  direction: "ascending" | "descending",
  limit: number,
  bound?: Anchor["entry"],
) => Promise<Window>;

async function source<T>(
  anchor: Anchor,
  owner: PersonId,
  ctx: Ctx<PiRoamPrincipal>,
  limit: number,
  use: (focus: ReturnType<typeof scoped>[number], before: Window, page: Page) => Promise<T>,
  valid = () => true,
) {
  const { session, conversation, entry } = anchor;
  if (!valid()) throw new Error("Unavailable");
  const feed = await ctx.get(AgentConversation, { session, conversation });
  try {
    const check = () => {
      const read = withTicks(feed, "read");
      if (!valid() || !read || feed.state.value.kind !== "live") throw new Error("Unavailable");
      return read;
    };
    // AgentConversation returns chronological items even for descending reads.
    const page: Page = async (direction, limit, bound) => {
      const range =
        bound === undefined ? {} : direction === "ascending" ? { minEntry: bound } : { maxEntry: bound };
      const rows = await check().entries({ ...range, order: direction, limit }, ctx);
      check();
      return {
        rows: rows.items as EntryRecord[],
        fromStart: direction === "ascending" ? bound === undefined : rows.more === false,
      };
    };
    const before = await page("descending", limit, entry);
    const earlier = scoped(before.rows, conversation, owner, before.fromStart);
    const focus = earlier.at(-1);
    if (!focus || focus.entry !== entry || focus.role !== anchor.role || focus.at !== anchor.messageAt)
      throw new Error("Missing");
    const result = await use(focus, before, page);
    check();
    return result;
  } finally {
    feed.release();
  }
}

export async function verify(
  hits: readonly SearchHit[],
  owner: PersonId,
  ctx: Ctx<PiRoamPrincipal>,
  valid: () => boolean,
): Promise<SearchHit[]> {
  if (!valid()) return [];
  const verified: SearchHit[] = [];
  for (let offset = 0; offset < hits.length; offset += 3) {
    if (!valid()) return [];
    ctx.abortSignal?.throwIfAborted();
    const results = await Promise.all(
      hits.slice(offset, offset + 3).map((hit) =>
        source(
          hit,
          owner,
          ctx,
          hit.role === "assistant" ? 32 : 1,
          async (focus) => {
            const core = hit.snippet.replace(/^…|…$/gu, "");
            const snippet = core.trim() && focus.text.includes(core) ? hit.snippet : clip(focus.text, 300);
            return { ...hit, snippet };
          },
          valid,
        ).catch(() => undefined),
      ),
    );
    verified.push(...results.filter((hit) => hit !== undefined));
  }
  return valid() ? verified : [];
}

export async function inspect(
  anchor: Anchor,
  request: Explore,
  ctx: Ctx<PiRoamPrincipal>,
  owner: PersonId,
  valid = () => true,
) {
  const { session, conversation, entry } = anchor;
  const limit = anchor.role === "assistant" || request.mode === "around" ? 32 : 1;
  return source(
    anchor,
    owner,
    ctx,
    limit,
    async (focus, before, page) => {
      const sample = ({ rows, fromStart }: Window) => scoped(rows, conversation, owner, fromStart);
      const excerpt = (row: typeof focus) => ({
        entry: row.entry,
        role: row.role,
        provenance: row.provenance,
        at: row.at,
        text: clip(row.text, 420),
        href: link({ ...anchor, entry: row.entry }),
      });
      let content;
      if (request.mode === "session") {
        const first = sample(await page("ascending", 40));
        const last = sample(await page("descending", 40));
        content = {
          sample: "First and last eligible messages within two 40-record windows, not a summary",
          messages: [
            ...new Map(
              [...first.slice(0, 3), ...last.slice(-3)].map((row) => [row.entry, excerpt(row)]),
            ).values(),
          ],
        };
      } else if (request.mode === "around") {
        const later = await page("ascending", 32, entry);
        // Preserve the turn across the inclusive page boundary.
        const both = sample({
          ...before,
          rows: [...before.rows, ...later.rows.filter((row) => row.id > entry)],
        });
        const index = both.findIndex((row) => row.entry === entry);
        content = {
          sample: "Up to two eligible messages per side within 32 records each way",
          messages: both.slice(Math.max(0, index - 2), index + 3).map(excerpt),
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
      return [
        quote({
          historical: true,
          provenance: focus.provenance,
          session,
          conversation,
          entry,
          href: link(anchor),
          ...content,
        }),
      ];
    },
    valid,
  );
}
