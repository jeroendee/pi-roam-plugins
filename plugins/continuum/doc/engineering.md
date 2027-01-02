# From a source to a reminder

## Shipped boundary: 0.1

The web facet adds a session composer control. Pi Roam's person-only `SessionSearch` checks read access. Continuum does not impersonate a person in a worker, read the raw search database, start archived workers or persist its own transcript copies. The web client queries Pi Roam, not a third-party model. No plugin prompt is added to idle sessions.

A query change replaces the results component and cancels outstanding work. Deduplicate by session, conversation and entry. Sort matches by time and group within one conversation, no more than three hits and no more than twenty minutes from the first hit. Order groups by their last hit. These are heuristics over the returned sample: intervening messages may be absent, and the same query may yield different groups later. They are not stable episode IDs.

Preview title, source coordinates, role, UTC time and up to 320 Unicode code points per snippet. A role is not a verified personal identity. JSON quoting keeps multiline excerpts distinct; a warning marks them as untrusted history. This does not neutralize prompt injection. Open the source to check context. A link is not a grant. A draft insertion is a deliberate copy, not a live reference. Treat drafts, sent copies and their own future search hits as separate disclosures.

## Shipped boundary: 0.2 — agent recall

`Permission` is an owner-only server object keyed by destination session. It holds the owner's native `SessionSearch` reference. Only a deliberate enable action registers a temporary search capability. The worker does not receive that reference. Its separate `Recall` endpoint derives the session from the authenticated worker principal, not the query. No private database, worker impersonation or Pi Roam patch is required.

The main agent can call `local__continuum__memory__search({query: "violet lighthouse"})` through Code Mode. Use a few distinctive words. Punctuation is treated as spacing. Version 0.2 accepted 20 searches per activation (including failed attempts), each with 3–120 characters and at least three letters or digits. Up to 30 matches are retrieved before excluding the destination; this may leave no matches. At most three recent groups of up to three excerpts are returned. This is lexical retrieval: an empty result is inconclusive. The tool namespace adds a short description to the model's available tools, not a history preload.

Results distinguish ready, off, invalid, limited and unavailable. Revoking removes the capability and an in-flight lookup must still match the same capability after search. Re-enabling cannot revive an earlier lookup. The server drops the grant on disposal of the owner object; multiple views may share it. No durable opt-in. The tests use two synthetic sessions, a scripted model and the real search indexer, plus a separate browser test of the control.

## 0.3 — Historical exploration

A search excerpt can identify an interesting statement without telling us whether the speaker later corrected it. Reading the original should cost more than finding a lead, but should not require exporting a transcript. Version 0.3 replaces the previous search-only permission with a new explicit grant. Nothing silently upgrades a reader.

The owner-only object follows the destination agent’s share list. Entries for unrelated agents, other people or groups block delegation. In 0.3, search results prioritized groups containing unseen entries (see 0.6 for current ordering). A repeated match retains the same opaque `ref` within the grant. References point at session, conversation, entry, timestamp and role, not stored message bodies. The agent cannot supply its own source coordinates. Revoke and re-enable deliberately invalidate all previous references.

```js
const found = await tools.local__continuum__memory__search({query: "violet lighthouse"});
if (found.status !== "ready" || !found.reminders.length) return found.status;
const {ref} = JSON.parse(found.reminders[0]).matches[0];
return await tools.local__continuum__memory__explore({ref, mode: "around"});
```

| Mode | Evidence returned |
| --- | --- |
| `read` | Up to 4,800 UTF-16 units of original visible text. Pass `next` as `offset` until null. |
| `around` | Focus and up to two excerpts per side, scanning at most 32 records each way. Intervening tools may leave gaps. |
| `session` | Bookends of the matched conversation, not all branches: up to three excerpts from each outer 40-record window. |
| `related` | Supply `query` with distinctive terms. Excludes both source and destination from the lexical sample. No claim of semantic similarity. |
| `cite` | Revalidate the hit and return its own Pi Coding route. In a deployment below a URL prefix, resolve against the Pi base. |

Except for related search, the server opens the ordinary `AgentConversation` under the actual granting principal. It checks Read and the anchor, drops other branches, filters to message text, and releases the hold. Sender wrappers, expanded mentions, chat digests, tools, images and thinking blocks are not the target text. A role is not proof of human authorship. Read access may start an idle worker; it does not restore an archive. Owners can still change access after a result is returned. Recheck context before relying on any historical quote.

The server serializes disclosure per grant by refusing concurrent requests. One activation allows up to 60 attempts and 48,000 UTF-16 units across serialized reminder strings, including metadata. `remaining` counts those units, not tokens. Each original lookup has a 12-second timeout. Empty responses still cost an attempt. A result too large for the remainder is refused, not silently truncated. `limited` means stop; `invalid` may require a new search; `unavailable` is not evidence that no source exists.

## Next experiments, not installed features

1. **Finer scope.** Explore named source sets, destination audience changes, exclusions and deletion semantics. Recheck access at retrieval. Do not equate project similarity with permission. Evaluate timelines and source-specific permissions.
2. **Better episodes.** Compare simple lexical retrieval with semantic segmentation on consented examples before adding embeddings. Keep provenance and derivations separate. Track author, date, scope, evidence, uncertainty and supersession. Distinguish an observation, an assertion, a proposal, a conditional intention and a confirmed decision. Avoid counting repeated quotations as independent evidence.
3. **Progressive recall.** Keep most history latent. Activate a small candidate set outside working context. Try zero tokens when irrelevant, 50–150 for hints, 150–500 for findings and 500–2,000 for passages on demand. These are experimental budgets, not measured savings. Suppress repeats and allow a fresh start. Explain why a hint surfaced.
4. **Reflection.** Only after useful retrieval, test incremental background comparison for contradictions, emerging patterns and unresolved opportunities. Make every interpretation inspectable, correctable and removable. Reflection proposes; it never executes an old instruction.

## Evidence to collect

Start with synthetic or explicitly approved examples. Include paraphrases, rejected alternatives, reversals, unrelated projects, a revoked source and a question with no answer. Check ranking, missed evidence, false reminders, attribution and chronological accuracy. Test rapid query changes, permission denial, a missing link provider, mobile layout and closing without insertion. Never use private transcripts as public test fixtures.

Compare against ordinary search and a curated wiki on the same questions. Measure latency, active context, total processing cost including background work, and effort for the person. Ask whether unexpected connections changed the outcome. A lower prompt count alone is not a reason to retire an existing workflow.

## 0.4 — Discovery

Search and related search accept up to three clues separated by `|`. For multi-clue queries, normalize to NFC, extract letter and digit runs, and deduplicate by lowercased word sets. Escape a separator as `\|` to keep the words together in one clue; punctuation itself is not indexed here. Each clue costs one attempt, reserved before dispatch. Run serial native queries with the original grant and recheck after each. No additional storage. Single-clue results retain the previous grouping. The ordinary person search without a bar still passes through unchanged.

Slide a 20-minute window from every hit within the same session and conversation. Select the best native rank per clue; deduplicate representative entries. Rank windows by distinct clues, best rank and recency. Suppress overlapping representatives. This is bounded by 90 hits and can miss relevant evidence. Version 0.4 returned at most three leads, prioritizing previously unseen representatives, with `matched` and excerpts capped at 140 code points plus an ellipsis. Neither the episode nor the clue count is a confidence score.

`explore({ref,mode:"passage",query:"decision"})` reads the same authorized visible text as `read`. Find a case-insensitive literal string (trimmed, at least three code points) with roughly 260 UTF-16 units on each side. `offset` starts the excerpt, `matchAt` locates the match and `next` is the next non-overlapping occurrence or null. Pass `next` as the next offset. `found:false` is not a semantic search result. This reduces returned text, not the underlying cost of fetching the original.

## 0.5 — Personal memory

This section supersedes earlier access rules. The person-only `MyPreferences` stores a versioned choice (default Manual). `Permission` requires both owner status and destination read access. Its lifetime follows the owner's composer hold, not a stored principal. The server watches mode, share list and a per-person/session pause row. Only a committed row changes pause state; a failed write is not a successful pause. Pauses store identifiers and a flag, no transcripts. Do not equate release by one tab with final release. Manual grants do not automatically renew. Automatic requires a private hold and no pause. Off suppresses both. Changing policy invalidates old handles; the active grant and availability are checked across awaits. No source database access, independent login or offline authorization.

The trusted worker reads `LiveDoc.run.inputs` and resolves placed submissions to original harness entries before and after each request. Require a nonempty stable run with one person across all inputs. Reject drawn, plugin, agent, mixed and missing input. The worker passes that person outside the model schema. The server independently checks worker session and granting owner identity. It trusts installed worker code for run provenance: this is not a sandbox against plugins invoking internal RPC directly. Queued work is not placed input; a later steer cannot erase earlier results.

For each clue, take up to 12 non-destination candidates from the first 30 index hits. Check original records in batches of three before ranking. This can wake workers; the 15-second verification deadline and candidate limit can reduce recall. Suppress unverified hits and use only visible matching text or a fresh excerpt, plus authorized session metadata. Follow-up reads recheck eligibility and read access. The destination and the related-search anchor session remain excluded from results. The human dialog is not scoped this way.

Owner inputs require the exact harness input kind and owner ID. Infer assistant context from bounded chronological records, not just visible text: start at a known beginning or after a completed answer, follow matching tool calls and results without returning tool payloads, and block on foreign, ambiguous or unknown context. This is a conservative inference, not a proof of causal attribution. Nearby and bookend samples use the same filter. An assistant can still quote a source. Follow citations before drawing conclusions.

Automatic quotas are shared across reattachments to the same destination in this server plugin instance, with one lookup at a time. A fixed hour starts on first automatic activation and renews on use after expiry. Reacquire references after expiry, revocation or restart. Manual retains its per-activation limits. These are disclosure limits, not token accounting or a global rate limit.

## 0.6 — Memory awareness

The worker renders a `memory-awareness` section when the resolved agent has Code Mode and callable search. It is static and conditional in wording: no permission checks, historical data or lookups during rendering. It can remain in model context even when recall is off. The tool guard and server still decide every lookup. In the scripted harness two successive requests each contained one effective cue (248 UTF-16 units including tags), not another copy each turn. This does not imply free provider context. Reload worker and server together: the internal remote name changed for the new request schema. No preference migration is required.

```js
const response = await tools.local__continuum__memory__search({
  query: "export | nested fields", format: "hint", order: "relevance"
});
if (response.status !== "ready" || !response.reminders.length) return response.status;
const {ref} = JSON.parse(response.reminders[0]).matches[0];
return await tools.local__continuum__memory__explore({ref, mode:"around"});
```

Search and related search accept the same optional settings. Full results remain the default. Hints retain the historical flag, title (40 code points), matched clue count for multi-clue queries, and each role, opaque reference and excerpt (64 code points); clipped fields add an ellipsis. Hints omit coordinates and dates. An owner input may include quotations. Use the original before attribution. Both formats verify candidates identically. The serialized reminders still count against the same budget. Only disclosed handles count as seen, including those shown as hints.

Default order is descending distinct clue count, then groups with unseen matches, then the previous deterministic order. `fresh` reverses the first two criteria. For a single clue both modes retain the earlier behavior. Neither is semantic ranking. The human dialog still uses its own unchanged presentation.

### Evidence and limits

`test/awareness.test.ts` compares fresh grants over identical synthetic sources. Six matches in three groups took 2,244 UTF-16 units for a JSON-serialized full tool reply and 1,231 for hints. Both made two clue lookups. `test/history.test.ts` used a real test index and two synthetic messages: 695 vs 381. These are examples, not predicted token savings. Shorter excerpts may cause more reads. No additional inference service or background scan runs.

An exploratory model exercise used synthetic sources, not private transcripts. Independent agents received the same eight questions in a batch with no history, baseline guidance, awareness guidance or awareness plus abbreviated excerpts. File reads simulated lookup and original verification with a fixed result per case. All three history-enabled arms recovered five case-specific facts and reported skipping the three self-contained controls. Without history, answers could still be sensible but lacked those details. In four further pairs of single-question sessions the awareness cue coincided with one additional case-specific detail. Agents were not told the expected answers, but could see the retrieval affordance. This is a small, unblinded-to-tools simulation, not an end-to-end live recall benchmark. It neither isolates native prompt placement nor establishes a general quality gain. Evaluate actual search choices, missed corrections, latency, total cost and unsupported assertions on future consented cases.

## 0.7 — Memory observability

Reload server and web together: the owner permission remote is now `observed-permission`. No preference migration or worker tool changes. After eligibility and budget checks, the grant projects a successful reply into the live permission state. One multi-clue request counts once, not once per charged attempt. Rejections and failures produce no row. The server may finish even if the worker later suppresses delivery. This is a recent activity view, not a security audit or an attribution of influence.

Newest first, at most ten events per live activation, up to nine source coordinates per event. Search rows include clipped session titles. No query field, excerpt, model reasoning or reference handle is stored in the list. Titles and IDs can themselves be sensitive. The list is not added to model context or written to a database. Other live owner tabs can keep it alive. It follows the grant lifetime, not the hourly quota window. Ending the grant (including pause, sharing the destination or the last hold closing) clears it. Source permissions can change after retrieval; links go through ordinary Pi Roam navigation and may no longer open. The view does not fetch previews.

Totals are for the visible window. Conversations are distinct session/conversation pairs, including citations. Messages opened counts distinct entries returned by `read`, even for partial pages. Passages count successful matches, not misses. Samples link the returned entries, not just the requested anchor. The server measures elapsed lookup time with a monotonic clock, rounded to milliseconds per call. Units are the sum of serialized reminder string lengths in UTF-16, excluding the response envelope. Neither metric measures model cost or end-to-end wait time.

## 0.8 — Recall indicator

Reload web and server together (`observed-permission` v2). Busy spans an admitted lookup, including failures; only successful replies increment the activation total. The ten-row source window is unchanged. The Coding dock has no public Share-adjacent slot in Pi Roam 1.12. The button portals into its own mount next to the local Share element and falls back to the original composer slot if that structure is absent.
