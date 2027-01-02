import { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import { LIMIT, type Activity, type Source } from "./activity.ts";

const labels: Record<Activity["kind"], string> = {
  search: "Search",
  related: "Related search",
  read: "Message page",
  passage: "Passage",
  around: "Nearby excerpts",
  session: "Conversation sample",
  cite: "Citation check",
};
const keyOf = (s: Source) => JSON.stringify([s.session, s.conversation]);

export function ActivityView({ rows }: { rows: readonly Activity[] }) {
  const titles = new Map<string, string>();
  const conversations = new Set<string>();
  const opened = new Set<string>();
  let units = 0,
    ms = 0,
    passages = 0;
  for (const row of rows) {
    units += row.units;
    ms += row.ms;
    if (row.kind === "passage" && row.sources.length) passages++;
    for (const s of row.sources) {
      conversations.add(keyOf(s));
      if (s.title && !titles.has(s.session)) titles.set(s.session, s.title);
      if (row.kind === "read") opened.add(JSON.stringify([s.session, s.conversation, s.entry]));
    }
  }
  return (
    <details
      style={{
        whiteSpace: "normal",
        marginBlock: 12,
        borderBlock: "1px solid currentColor",
        paddingBlock: 10,
      }}
    >
      <summary style={{ cursor: "pointer" }}>
        <strong>Recent agent lookups</strong> · {rows.length} · {units.toLocaleString()} UTF-16 units
      </summary>
      <p>
        Conversations: {conversations.size} · Messages opened: {opened.size} · Passages: {passages} ·{" "}
        {ms.toLocaleString()} ms total
      </p>
      <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {rows.map((row, i) => {
          const groups = new Map<string, Source[]>();
          for (const src of row.sources) {
            const key = keyOf(src);
            const group = groups.get(key) ?? [];
            group.push(src);
            groups.set(key, group);
          }
          return (
            <li key={`${row.at}-${i}`} style={{ paddingBlock: 7 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                <strong>
                  {labels[row.kind]}
                  {!row.sources.length ? " · No matches" : ""}
                </strong>
                <small>
                  {new Date(row.at).toLocaleTimeString()} · {row.units.toLocaleString()} units ·{" "}
                  {row.ms.toLocaleString()} ms
                </small>
              </div>
              {Array.from(groups, ([key, sources]) => {
                const first = sources[0]!;
                return (
                  <div key={key} style={{ overflowWrap: "anywhere" }}>
                    <bdi>{titles.get(first.session) || `Session …${first.session.slice(-8)}`}</bdi> ·
                    conversation {first.conversation}
                    {sources.map((s) => (
                      <TranscriptEntryLink
                        key={s.entry}
                        session={s.session}
                        conversation={s.conversation}
                        entry={s.entry}
                      >
                        {(href) => (
                          <a
                            style={{ marginInlineStart: 8, color: "inherit" }}
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                          >
                            #{s.entry}
                          </a>
                        )}
                      </TranscriptEntryLink>
                    ))}
                  </div>
                );
              })}
            </li>
          );
        })}
      </ol>
      <small>
        Last {LIMIT} successful server lookups during this activation, newest first. Counts include empty
        searches. Units measure serialized reminders, not tokens. A lookup does not prove the model received
        or used a result.
      </small>
    </details>
  );
}
