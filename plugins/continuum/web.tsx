import { Button } from "@earendil-works/elanor-react";
import { defineFacet, QUERY_MAX, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { SessionSearch } from "@earendil-works/pi-roam/v1/search";
import { useAction, useComponent, useHeld } from "@earendil-works/pi-roam/v1/web";
import {
  composerPart,
  type ComposerButtonProps,
  TranscriptEntryLink,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { episodes, reminder } from "./episodes.ts";
import { clues, discover, type Batch } from "./discovery.ts";
import { Permission } from "./recall.ts";
import { continuumPlugin } from "./plugin.ts";

const params = {};
const noTicks = [] as const;
type Insert = (text: string) => void;

function Results({ query, insert }: { query: string; insert: Insert }) {
  const hold = useHeld(SessionSearch, params, noTicks);
  const held = hold.kind === "ready" ? hold.held : undefined;
  const search = held?.plain.search;
  const { overlap } = useAction(held);
  const run = useEffectEvent(overlap);
  const [result, setResult] = useState<{ search: typeof search; batches?: Batch[] }>();
  useEffect(() => {
    if (!search) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const terms = query.includes("|") ? clues(query) : [query];
        const answer = await run(async (ctx) => {
          const batches: Batch[] = [];
          for (const clue of terms) {
            abort.signal.throwIfAborted();
            const hits = await search({ query: clue, limit: 30 }, withAbortSignal(abort.signal, ctx));
            batches.push({ clue, hits });
          }
          return batches;
        });
        if (!abort.signal.aborted)
          setResult(answer.kind === "done" ? { search, batches: answer.value } : { search });
      } catch {
        if (!abort.signal.aborted) setResult({ search });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, search]);
  if (query.includes("|") && !clues(query).length)
    return <p role="status">Use up to three clues, each with at least three letters or digits.</p>;
  if (hold.kind === "loading" || (search && result?.search !== search))
    return <p role="status">Searching…</p>;
  if (!search || !result?.batches) return <p role="alert">Search unavailable. Try reopening Continuum.</p>;
  const multi = result.batches.length > 1;
  const leads = multi
    ? discover(result.batches)
    : episodes(result.batches[0]!.hits).map((group) => ({ group, matched: [] as string[] }));
  if (!leads.length) return <p role="status">No indexed matches.</p>;
  return (
    <>
      <p role="status">
        {multi
          ? "Ranked by clues in the same 20-minute window. Up to 30 hits per clue."
          : "Up to 30 matches grouped by time."}{" "}
        Check who can read the destination before inserting.
      </p>
      {leads.map(({ group, matched }) => {
        const first = group[0]!;
        const text = reminder(group);
        return (
          <section
            key={JSON.stringify([first.session, first.conversation, first.entry])}
            style={{ paddingBlock: 16, borderTop: "1px solid currentColor" }}
          >
            <strong>
              {first.place.title || "Session"} · {new Date(first.messageAt).toLocaleString()}
            </strong>
            {multi && (
              <div style={{ marginTop: 8, whiteSpace: "normal" }}>
                <strong>
                  {matched.length} of {result.batches!.length} clues
                </strong>{" "}
                · {matched.join(" · ")}
              </div>
            )}
            <pre
              style={{
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
                userSelect: "text",
                fontSize: "0.85em",
              }}
            >
              {text}
            </pre>
            <Button type="button" density="compact" hierarchy="secondary" onClick={() => insert(text)}>
              Insert into draft
            </Button>
            {group.map((hit) => (
              <TranscriptEntryLink
                key={hit.entry}
                session={hit.session}
                conversation={hit.conversation}
                entry={hit.entry}
              >
                {(href) => (
                  <a
                    style={{ marginInlineStart: 12, color: "inherit" }}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open original · {hit.role} #{hit.entry}
                  </a>
                )}
              </TranscriptEntryLink>
            ))}
          </section>
        );
      })}
    </>
  );
}

const fields = ["enabled"] as const;
function Recall({ insert, focus, where }: ComposerButtonProps) {
  const permission = useHeld(Permission, where.session ? { session: where.session } : undefined, fields);
  const access = permission.kind === "ready" ? permission.held : undefined;
  const action = useAction(access);
  const enabled = access?.data.enabled === true;
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  function add(text: string) {
    dialog.current?.close();
    insert(`\n${text}\n`);
    focus();
  }
  return (
    <>
      <Button
        type="button"
        density="compact"
        hierarchy="secondary"
        onClick={() => {
          dialog.current?.showModal();
          dialog.current?.querySelector("input")?.focus();
        }}
      >
        {enabled ? "Recall · Agent on" : "Recall"}
      </Button>
      <dialog
        ref={dialog}
        aria-label="Continuum"
        onClose={() => setQuery("")}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        style={{
          width: "min(42rem, 90vw)",
          maxHeight: "75vh",
          margin: "auto",
          padding: 20,
          borderRadius: 12,
          overflow: "auto",
          background: "Canvas",
          color: "CanvasText",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <strong>Continuum</strong>
          <Button
            type="button"
            density="compact"
            hierarchy="secondary"
            onClick={() => dialog.current?.close()}
          >
            Close
          </Button>
        </div>
        {access && (
          <div style={{ marginBlock: 12, whiteSpace: "normal" }}>
            <p>
              Agent recall lets this session search across your readable conversations, including other
              projects. Reading may wake other sessions. Full messages can reach the model provider and
              session readers. Use a private session only. Up to 48,000 characters or 60 attempts (one per
              clue or read) while connected. Use Off before leaving; other tabs can keep access active.
              Turning it off cannot retract results.
            </p>
            <Button
              type="button"
              density="compact"
              hierarchy="secondary"
              disabled={action.pending}
              onClick={() => void action.run((ctx) => access.plain.change({ enabled: !enabled }, ctx))}
            >
              {enabled ? "Turn off agent recall" : "Enable agent recall for this session"}
            </Button>
            {action.error && (
              <span role="alert">
                {" "}
                Could not change access. Check that only you and this session’s agents have access.
              </span>
            )}
          </div>
        )}
        <input
          type="search"
          aria-label="Search past messages"
          placeholder="Search past messages…"
          value={query}
          style={{
            width: "100%",
            padding: 8,
            marginBlock: 12,
            border: "1px solid currentColor",
            borderRadius: 6,
          }}
          maxLength={QUERY_MAX}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
        />
        <p style={{ whiteSpace: "normal" }}>
          Connect clues across messages with <strong>|</strong> — for example, <em>lighthouse | downtime</em>.
        </p>
        {query.trim() && <Results key={query.trim()} query={query.trim()} insert={add} />}
      </dialog>
    </>
  );
}

export default defineFacet((_host, self) => {
  composerPart(self, {
    slot: "below",
    part: continuumPlugin.id("recall"),
    component: function Control(props) {
      const link = useComponent(TranscriptEntryLink);
      return link && props.where.session ? <Recall key={JSON.stringify(props.where)} {...props} /> : null;
    },
  });
});
