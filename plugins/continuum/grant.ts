import { randomUUID } from "node:crypto";
import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import type { SearchHit } from "@earendil-works/pi-roam/v1/search";
import { clip, episodes, quote } from "./episodes.ts";
import type { Anchor, Reader } from "./history.ts";
import type { Explore, Result } from "./recall.ts";

type Search = (query: string, context: Context) => Promise<readonly SearchHit[]>;
type Grant = {
  search: Search;
  live: () => boolean;
  reader: Reader;
  attempts: number;
  remaining: number;
  refs: Map<string, Anchor>;
  issued: Map<string, string>;
  busy: boolean;
};
const empty = (status: Result["status"]): Result => ({ status, reminders: [] });

// Only retain coordinates, not transcripts. Handles are stable within this activation.
function handle(grant: Grant, hit: SearchHit) {
  const { session, conversation, entry, role, messageAt } = hit;
  const key = JSON.stringify([session, conversation, entry]);
  const existing = grant.issued.get(key);
  if (existing) return existing;
  const ref = randomUUID();
  grant.issued.set(key, ref);
  grant.refs.set(ref, { session, conversation, entry, role, messageAt });
  return ref;
}

export class Grants {
  private readonly active = new Map<SessionId, Grant>();

  enable(session: SessionId, search: Search, live: () => boolean, reader: Reader) {
    if (this.active.has(session)) throw new Error("Another owner is already sharing search here.");
    const grant: Grant = {
      search,
      live,
      reader,
      attempts: 60,
      remaining: 48000,
      refs: new Map(),
      issued: new Map(),
      busy: false,
    };
    this.active.set(session, grant);
    return () => {
      if (this.active.get(session) === grant) this.active.delete(session);
    };
  }

  async lookup(session: SessionId, request: { query: string } | Explore, ctx: Context): Promise<Result> {
    const grant = this.active.get(session);
    const valid = () => this.active.get(session) === grant && grant?.live();
    if (!grant || !valid()) return empty("off");
    const anchor = "ref" in request ? grant.refs.get(request.ref) : undefined;
    if ("ref" in request && !anchor) return empty("invalid");
    const words = request.query?.match(/[\p{L}\p{N}]+/gu) ?? [];
    if (!("mode" in request) || request.mode === "related") {
      if (Array.from(words.join("")).length < 3 || (request.query?.length ?? 0) > 120)
        return empty("invalid");
    }
    if (!grant.attempts || !grant.remaining || grant.busy) return empty("limited");
    grant.attempts--;
    grant.busy = true;
    try {
      let reminders: string[];
      if (anchor && "mode" in request && request.mode !== "related") {
        reminders = await grant.reader(anchor, request, ctx);
      } else {
        const hits = await grant.search(words.join(" "), ctx);
        if (!valid()) return empty("off");
        const groups = episodes(hits.filter((h) => h.session !== session && h.session !== anchor?.session));
        const fresh = groups.filter((group) =>
          group.some((h) => !grant.issued.has(JSON.stringify([h.session, h.conversation, h.entry]))),
        );
        reminders = [...new Set([...fresh, ...groups])].slice(0, 3).map((group) =>
          quote({
            historical: true,
            title: clip(group[0]!.place.title, 80),
            session: group[0]!.session,
            conversation: group[0]!.conversation,
            matches: group.map((h) => ({
              ref: handle(grant, h),
              entry: h.entry,
              role: h.role,
              at: h.messageAt,
              excerpt: clip(h.snippet, 320),
            })),
          }),
        );
      }
      if (!valid()) return empty("off");
      const cost = reminders.reduce((n, item) => n + item.length, 0);
      if (cost > grant.remaining) return empty("limited");
      grant.remaining -= cost;
      return { status: "ready", reminders, remaining: grant.remaining };
    } catch {
      ctx.abortSignal?.throwIfAborted();
      return empty(valid() ? "unavailable" : "off");
    } finally {
      grant.busy = false;
    }
  }
}
