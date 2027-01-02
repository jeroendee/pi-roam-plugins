import { randomUUID } from "node:crypto";
import type { Context, SessionId, PersonId } from "@earendil-works/pi-roam/v1";
import type { SearchHit } from "@earendil-works/pi-roam/v1/search";
import { clip, episodes, quote } from "./episodes.ts";
import { clues, discover, type Batch } from "./discovery.ts";
import type { Activity, Source } from "./activity.ts";
import type { Anchor, Reader } from "./history.ts";
import type { Explore, Query, Result } from "./recall.ts";

type Search = (query: string, context: Context) => Promise<readonly SearchHit[]>;
type Budget = { attempts: number; remaining: number; busy: boolean; until: number };
function budget(now: number): Budget {
  return { attempts: 60, remaining: 48000, busy: false, until: now + 3600000 };
}
type Grant = {
  search: Search;
  live: () => boolean;
  reader: Reader;
  observe?: (event: Activity) => void;
  progress?: (busy: boolean) => void;
  owner?: PersonId;
  budget: Budget;
  automatic: boolean;
  refs: Map<string, Anchor>;
  issued: Map<string, string>;
};
const empty = (status: Result["status"]): Result => ({ status, reminders: [] });

// Only retain coordinates, not transcripts. Handles are stable within this activation.
function handle(grant: Grant, hit: SearchHit, pending: Map<string, { ref: string; anchor: Anchor }>) {
  const { session, conversation, entry, role, messageAt } = hit;
  const key = JSON.stringify([session, conversation, entry]);
  const existing = grant.issued.get(key);
  if (existing) return existing;
  const ref = randomUUID();
  pending.set(key, { ref, anchor: { session, conversation, entry, role, messageAt } });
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
    observe?: (event: Activity) => void,
    progress?: (busy: boolean) => void,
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
      observe,
      progress,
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
    request: Query | Explore,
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
    const started = performance.now();
    const sources: Source[] = [];
    try {
      grant.progress?.(true);
      const pending = new Map<string, { ref: string; anchor: Anchor }>();
      let reminders: string[];
      if (anchor && "mode" in request && request.mode !== "related") {
        reminders = await grant.reader(anchor, request, ctx);
        if (grant.observe && reminders.length) {
          // inspect emits one verified, internally serialized record. Samples
          // link only messages actually returned, not the bookend anchor.
          const { session, conversation, entry } = anchor;
          const add = (id: Anchor["entry"]) => sources.push({ session, conversation, entry: id, title: "" });
          if (request.mode === "around" || request.mode === "session") {
            const sample = JSON.parse(reminders[0]!);
            for (const row of sample.messages) add(row.entry);
          } else if (request.mode !== "passage" || JSON.parse(reminders[0]!).found) add(entry);
        }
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
        const hint = request.format === "hint";
        const preferFresh = request.order === "fresh";
        // Stable ties retain the native rank and time order. Repetition must
        // not bury a multi-clue lead beneath incidental one-clue matches.
        const ranked = leads.map((lead) => ({
          ...lead,
          unseen: Number(
            lead.group.some((h) => !grant.issued.has(JSON.stringify([h.session, h.conversation, h.entry]))),
          ),
        }));
        ranked.sort((a, b) => {
          const coverage = b.matched.length - a.matched.length;
          const novelty = b.unseen - a.unseen;
          return preferFresh ? novelty || coverage : coverage || novelty;
        });
        reminders = ranked.slice(0, 3).map(({ group, matched }) => {
          const first = group[0]!;
          const matches = group.map((h) => {
            const ref = handle(grant, h, pending);
            if (grant.observe)
              sources.push({
                session: h.session,
                conversation: h.conversation,
                entry: h.entry,
                title: clip(first.place.title, hint ? 40 : 80).replace(/\p{Bidi_Control}/gu, ""),
              });
            if (hint) return { ref, role: h.role, excerpt: clip(h.snippet, 64) };
            return {
              ref,
              entry: h.entry,
              role: h.role,
              origin: h.role === "user" ? "owner input" : "assistant in owner context",
              at: h.messageAt,
              excerpt: clip(h.snippet, multi ? 140 : 320),
            };
          });
          if (hint)
            return quote({
              historical: true,
              title: clip(first.place.title, 40),
              ...(multi ? { clues: matched.length } : {}),
              matches,
            });
          return quote({
            historical: true,
            ...(multi ? { matched } : {}),
            title: clip(first.place.title, 80),
            session: first.session,
            conversation: first.conversation,
            matches,
          });
        });
      }
      if (!valid()) return empty("off");
      const cost = reminders.reduce((n, item) => n + item.length, 0);
      if (cost > quota.remaining) return empty("limited");
      // A refused result must not influence future novelty or mint references.
      for (const [key, { ref, anchor }] of pending) {
        grant.issued.set(key, ref);
        grant.refs.set(ref, anchor);
      }
      quota.remaining -= cost;
      if (grant.observe)
        grant.observe({
          kind: "mode" in request ? request.mode : "search",
          at: this.clock(),
          ms: Math.round(performance.now() - started),
          units: cost,
          sources,
        });
      return { status: "ready", reminders, remaining: quota.remaining };
    } catch {
      ctx.abortSignal?.throwIfAborted();
      return empty(valid() ? "unavailable" : "off");
    } finally {
      quota.busy = false;
      if (this.active.get(session) === grant) grant.progress?.(false);
    }
  }
}
