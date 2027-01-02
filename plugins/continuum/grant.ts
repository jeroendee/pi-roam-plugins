import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import type { SearchHit } from "@earendil-works/pi-roam/v1/search";
import { episodes, reminder } from "./episodes.ts";
import type { Result } from "./recall.ts";

type Search = (query: string, context: Context) => Promise<readonly SearchHit[]>;
type Grant = { search: Search; live: () => boolean; remaining: number };
const off = (): Result => ({ status: "off", reminders: [] });

// One capability per destination, owned by a live, owner-only permission object.
export class Grants {
  private readonly active = new Map<SessionId, Grant>();

  enable(session: SessionId, search: Search, live: () => boolean) {
    if (this.active.has(session)) throw new Error("Another owner is already sharing search here.");
    const grant = { search, live, remaining: 20 };
    this.active.set(session, grant);
    return () => {
      if (this.active.get(session) === grant) this.active.delete(session);
    };
  }

  async lookup(session: SessionId, query: string, ctx: Context): Promise<Result> {
    const grant = this.active.get(session);
    if (!grant?.live()) return off();
    const words = query.match(/[\p{L}\p{N}]+/gu) ?? [];
    if (Array.from(words.join("")).length < 3 || query.length > 120) return { status: "invalid", reminders: [] };
    if (!grant.remaining) return { status: "limited", reminders: [] };
    grant.remaining--;
    let hits: readonly SearchHit[];
    try {
      hits = await grant.search(words.join(" "), ctx);
    } catch {
      ctx.abortSignal?.throwIfAborted();
      return this.active.get(session) === grant ? { status: "unavailable", reminders: [] } : off();
    }
    if (this.active.get(session) !== grant || !grant.live()) return off();
    const groups = episodes(hits.filter(hit => hit.session !== session));
    return { status: "ready", reminders: groups.slice(0, 3).map(reminder) };
  }
}
