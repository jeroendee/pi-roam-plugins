import type { SearchHit } from "@earendil-works/pi-roam/v1/search";

// A bar separates independent clues. Escaped bars belong to the native query.
export function clues(query: string) {
  const pieces = query.split(/(?<!\\)\|/u);
  if (pieces.length > 3) return [];
  const result = new Map<string, string>();
  for (const piece of pieces) {
    const value = piece.replaceAll("\\|", "|").trim().replace(/\s+/gu, " ");
    const words = value.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];
    if (!words.length || value.length > 120 || Array.from(words.join("")).length < 3) return [];
    const key = [...new Set(words.map((w) => w.toLowerCase()))].sort().join(" ");
    if (!result.has(key)) result.set(key, words.join(" "));
  }
  return [...result.values()];
}

export type Batch = { clue: string; hits: readonly SearchHit[] };
export type Lead = { group: SearchHit[]; matched: string[]; bestRank: number };

// Keep one representative per clue in each time window. A prolific speaker cannot
// crowd out the message which supplies the second clue. Do not mix branches.
export function discover(batches: Batch[]): Lead[] {
  const rows = batches.flatMap(({ clue, hits }) => hits.map((hit, rank) => ({ hit, rank, clue })));
  rows.sort((a, b) => a.hit.messageAt - b.hit.messageAt || a.hit.entry - b.hit.entry);
  // At most 90 rows. Slide from every hit so a nearby pair survives a window boundary.
  const leads = rows.map(({ hit: first }) => {
    const best = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const { session, conversation, messageAt } = row.hit;
      if (
        session !== first.session ||
        conversation !== first.conversation ||
        messageAt < first.messageAt ||
        messageAt - first.messageAt > 20 * 60_000
      )
        continue;
      const previous = best.get(row.clue);
      if (!previous || previous.rank > row.rank) best.set(row.clue, row);
    }
    const choices = [...best.values()].sort(
      (a, b) => a.hit.messageAt - b.hit.messageAt || a.hit.entry - b.hit.entry,
    );
    return {
      group: [...new Map(choices.map(({ hit }) => [hit.entry, hit])).values()],
      matched: [...best.keys()],
      bestRank: Math.min(...choices.map((c) => c.rank)),
    };
  });
  leads.sort(
    (a, b) =>
      b.matched.length - a.matched.length ||
      a.bestRank - b.bestRank ||
      b.group.at(-1)!.messageAt - a.group.at(-1)!.messageAt,
  );
  const used = new Set<string>();
  return leads.filter(({ group }) => {
    const keys = group.map((h) => JSON.stringify([h.session, h.conversation, h.entry]));
    if (keys.some((key) => used.has(key))) return false;
    for (const key of keys) used.add(key);
    return true;
  });
}

// Search the original, not a lowercased copy: case folding can change string length.
export function passage(text: string, query: string, offset: number) {
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
  pattern.lastIndex =
    offset +
    (offset > 0 &&
    /[\uD800-\uDBFF]/.test(text.charAt(offset - 1)) &&
    /[\uDC00-\uDFFF]/.test(text.charAt(offset))
      ? 1
      : 0);
  const match = pattern.exec(text);
  if (!match) return { found: false, next: null };
  let start = Math.max(0, match.index - 260);
  let end = Math.min(text.length, match.index + match[0].length + 260);
  if (/[\uDC00-\uDFFF]/.test(text.charAt(start))) start--;
  if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end++;
  const next = pattern.exec(text)?.index ?? null;
  return { found: true, offset: start, matchAt: match.index, text: text.slice(start, end), next };
}
