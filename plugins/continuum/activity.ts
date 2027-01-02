import { arr, int, obj, oneOf, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { HistoryEntryId } from "@earendil-works/pi-roam/v1/search";

// The only projection sent to the owner. Never include queries, excerpts,
// model arguments, opaque handles or arbitrary URLs.
const Source = obj({
  session: SessionId,
  conversation: ConversationKey,
  entry: HistoryEntryId,
  title: str({ max: 162 }),
});
export type Source = Static<typeof Source>;
const Count = int({ min: 0 });
export const Activity = obj({
  kind: oneOf("search", "related", "read", "around", "session", "passage", "cite"),
  at: Count,
  ms: Count,
  units: Count,
  sources: arr(Source, { max: 9 }),
});
export type Activity = Static<typeof Activity>;
export const LIMIT = 10;
export const Recent = arr(Activity, { max: LIMIT });
export function recent(previous: Activity[], event: Activity) {
  return [event, ...previous.slice(0, LIMIT - 1)];
}

export function badgeText(total: number) {
  return total === 0 ? "" : total > 999 ? "999+" : String(total);
}
