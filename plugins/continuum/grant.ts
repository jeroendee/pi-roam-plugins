import { randomUUID } from "node:crypto";
import type { Context, SessionId, PersonId } from "@earendil-works/pi-roam/v1";
import type { SearchHit } from "@earendil-works/pi-roam/v1/search";
import { clip, episodes, quote } from "./episodes.ts";
import { clues, discover, type Batch } from "./discovery.ts";
import type { Anchor, Reader } from "./history.ts";
import type { Explore, Result } from "./recall.ts";

type Search = (query: string, context: Context) => Promise<readonly SearchHit[]>;
type Budget = { attempts: number; remaining: number; busy: boolean; until: number };
function budget(now: number): Budget {
  return { attempts: 60, remaining: 48000, busy: false, until: now + 3600000 };
}
type Grant = {
  search: Search;
  live: () => boolean;
  reader: Reader;
  owner?: PersonId;
  budget: Budget;
  automatic: boolean;
  refs: Map<string, Anchor>;
  issued: Map<string, string>;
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

  private readonly quotas = new Map<SessionId, Budget>();
  private readonly clock: () => number;
  constructor(clock: () => number = Date.now) {
    this.clock = clock;
  }
  enable(
    session: SessionId,
    search: Search,
    live: () => boolean,
    reader: Reader,
    owner?: PersonId,
    automatic = false,
  ) {
    if (this.active.has(session)) throw new Error("Another owner is already sharing search here.");
    const now = this.clock();
    for (const [id, b] of this.quotas)
      if (!b.busy && b.until <= now && !this.active.has(id)) this.quotas.delete(id);
    const quota = automatic ? (this.quotas.get(session) ?? budget(now)) : budget(now);
    if (automatic) this.quotas.set(session, quota);
    const grant: Grant = {
      search,
      live,
      reader,
      owner,
      budget: quota,
      automatic,
      refs: new Map(),
      issued: new Map(),
    };
    this.active.set(session, grant);
    return () => {
      if (this.active.get(session) === grant) this.active.delete(session);
    };
  }

  async lookup(
    session: SessionId,
    request: { query: string } | Explore,
    ctx: Context,
    person?: PersonId,
  ): Promise<Result> {
    const grant = this.active.get(session);
    const valid = () => this.active.get(session) === grant && grant?.live();
    if (!grant || grant.owner !== person || !valid()) return empty("off");
    const quota = grant.budget;
    if (grant.automatic && !quota.busy && quota.until <= this.clock()) {
      Object.assign(quota, budget(this.clock()));
      grant.refs.clear();
      grant.issued.clear();
    }
    const anchor = "ref" in request ? grant.refs.get(request.ref) : undefined;
    if ("ref" in request && !anchor) return empty("invalid");
    const query = request.query?.trim() ?? "";
    const searching = !("mode" in request) || request.mode === "related";
    const terms = searching ? clues(query) : [];
    if (searching && (!terms.length || query.length > 120)) return empty("invalid");
    if ("mode" in request && request.mode === "passage" && Array.from(query).length < 3)
      return empty("invalid");
    const calls = Math.max(1, terms.length);
    if (quota.attempts < calls || !quota.remaining || quota.busy) return empty("limited");
    quota.attempts -= calls;
    quota.busy = true;
    try {
      let reminders: string[];
      if (anchor && "mode" in request && request.mode !== "related") {
        reminders = await grant.reader(anchor, request, ctx);
      } else {
        const batches: Batch[] = [];
        for (const clue of terms) {
          const hits = await grant.search(clue, ctx);
          if (!valid()) return empty("off");
          batches.push({
            clue,
            hits: hits.filter((h) => h.session !== session && h.session !== anchor?.session),
          });
        }
        const multi = batches.length > 1;
        const leads = multi
          ? discover(batches)
          : episodes(batches[0]!.hits).map((group) => ({ group, matched: [] as string[] }));
        const fresh = leads.filter(({ group }) =>
          group.some((h) => !grant.issued.has(JSON.stringify([h.session, h.conversation, h.entry]))),
        );
        const ordered = [...new Set([...fresh, ...leads])];

        reminders = ordered.slice(0, 3).map(({ group, matched }) =>
          quote({
            historical: true,
            ...(multi ? { matched } : {}),
            title: clip(group[0]!.place.title, 80),
            session: group[0]!.session,
            conversation: group[0]!.conversation,
            matches: group.map((h) => ({
              ref: handle(grant, h),
              entry: h.entry,
              role: h.role,
              origin: h.role === "user" ? "owner input" : "assistant in owner context",
              at: h.messageAt,
              excerpt: clip(h.snippet, multi ? 140 : 320),
            })),
          }),
        );
      }
      if (!valid()) return empty("off");
      const cost = reminders.reduce((n, item) => n + item.length, 0);
      if (cost > quota.remaining) return empty("limited");
      quota.remaining -= cost;
      return { status: "ready", reminders, remaining: quota.remaining };
    } catch {
      ctx.abortSignal?.throwIfAborted();
      return empty(valid() ? "unavailable" : "off");
    } finally {
      quota.busy = false;
    }
  }
}
