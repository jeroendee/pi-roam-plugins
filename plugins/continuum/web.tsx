import { RecallButton, RecallPlacement } from "./recall-button.tsx";
import { ActivityView } from "./activity-view.tsx";
import { Button } from "@earendil-works/elanor-react";
import { Translations, defineFacet, QUERY_MAX, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { SessionSearch } from "@earendil-works/pi-roam/v1/search";
import { createPortal, useAction, useComponent, useHeld } from "@earendil-works/pi-roam/v1/web";
import {
  composerPart,
  type ComposerButtonProps,
  TranscriptEntryLink,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { episodes, reminder } from "./episodes.ts";
import { clues, discover, type Batch } from "./discovery.ts";
import {
  PreferenceChoice,
  preferenceView,
  usePreference,
  type PreferenceControlProps,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { MemoryMode, type Mode, Permission } from "./recall.ts";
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

const messages = continuumPlugin.messages({
  en: {
    title: "Continuum · Agent recall",
    description:
      "Automatic lets agents answering your inputs recall past messages across projects while a private session is open. Results can reach the model provider. Off stops new lookups everywhere, not previous disclosures.",
  },
});
const choices = [
  { value: "off", label: "Off" },
  { value: "manual", label: "Manual" },
  { value: "automatic", label: "Automatic" },
] as const;
function ModePicker(props: PreferenceControlProps) {
  const [mode, setMode] = usePreference(MemoryMode);
  return <PreferenceChoice<Mode> {...props} value={mode} options={choices} onPick={setMode} />;
}
const fields = ["enabled", "mode", "paused", "privateHere", "activity", "busy", "total"] as const;
function Recall({ insert, focus, where }: ComposerButtonProps) {
  const permission = useHeld(Permission, where.session ? { session: where.session } : undefined, fields);
  const access = permission.kind === "ready" ? permission.held : undefined;
  const action = useAction(access);
  const enabled = access?.data.enabled === true;
  const active = enabled && access?.data.privateHere === true;
  const total = active ? access.data.total : 0;
  const rows = access?.data.activity;
  const activity = enabled && access?.data.privateHere ? (rows ?? []) : [];
  const [, setMode] = usePreference(MemoryMode);
  const automatic = access?.data.mode === "automatic";
  const paused = access?.data.paused && automatic;
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  function add(text: string) {
    dialog.current?.close();
    insert(`\n${text}\n`);
    focus();
  }
  return (
    <>
      <RecallPlacement>
        <RecallButton
          active={active}
          paused={!!paused}
          total={total}
          busy={active && access.data.busy}
          open={() => {
            dialog.current?.showModal();
            dialog.current?.querySelector("input")?.focus();
          }}
        />
      </RecallPlacement>
      {createPortal(<dialog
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
        {active && <p>{total} agent {total === 1 ? "lookup" : "lookups"} this activation</p>}
        {activity.length > 0 && <ActivityView rows={activity} />}
        {access && (
          <div style={{ marginBlock: 12, whiteSpace: "normal" }}>
            <label
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
            >
              <strong>Agent recall · all sessions</strong>
              <select
                aria-label="Agent recall mode"
                value={access.data.mode}
                disabled={action.pending}
                style={{
                  padding: 6,
                  background: "Canvas",
                  color: "CanvasText",
                  border: "1px solid currentColor",
                  borderRadius: 6,
                }}
                onChange={(event) => {
                  const mode = event.target.value as Mode;
                  void action.run((ctx) => setMode(mode, ctx));
                }}
              >
                {choices.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Automatic enables recall across projects in open private sessions when the agent answers your
              input. Other tabs can keep access live. Searches can wake source sessions. Trust the installed
              plugins: they share the worker. Replies may quote other people or tools. Messages may reach the
              model provider and session readers. Off stops new lookups everywhere but cannot retract results.
            </p>
            {access.data.mode !== "off" && (
              <>
                <p>
                  {automatic ? "Per session per hour" : "Per manual activation"}: up to 60 attempts and 48,000
                  UTF-16 units.{" "}
                  {automatic && "A pause stays in effect here until you resume automatic recall."}
                </p>
                {!access.data.privateHere ? (
                  <p role="status">Agent recall requires a private session.</p>
                ) : (
                  <Button
                    type="button"
                    density="compact"
                    hierarchy="secondary"
                    disabled={action.pending}
                    onClick={() =>
                      void action.run((ctx) =>
                        automatic
                          ? access.plain.pause({ paused: !paused }, ctx)
                          : access.plain.change({ enabled: !enabled }, ctx),
                      )
                    }
                  >
                    {automatic
                      ? paused
                        ? "Resume in this session"
                        : "Pause in this session"
                      : enabled
                        ? "Turn off agent recall"
                        : "Enable agent recall for this session"}
                  </Button>
                )}
              </>
            )}
            {action.error && (
              <span role="alert">
                {" "}
                Change not confirmed. Recall may still be active. Check the current setting or choose Off.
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
      </dialog>, document.body)}
    </>
  );
}

export default defineFacet((_host, self) => {
  self.contribute(Translations, messages.translations);
  preferenceView(self, {
    preference: MemoryMode,
    title: messages.message("title"),
    description: messages.message("description"),
    component: ModePicker,
  });
  composerPart(self, {
    slot: "below",
    part: continuumPlugin.id("recall"),
    component: function Control(props) {
      const link = useComponent(TranscriptEntryLink);
      return link && props.where.session ? <Recall key={JSON.stringify(props.where)} {...props} /> : null;
    },
  });
});
