# From a source to a reminder

## Shipped boundary: 0.1

The web facet adds a session composer control. Pi Roam's person-only `SessionSearch` checks read access. Continuum does not impersonate a person in a worker, read the raw search database, start archived workers or persist its own transcript copies. The web client queries Pi Roam, not a third-party model. No plugin prompt is added to idle sessions.

A query change replaces the results component and cancels outstanding work. Deduplicate by session, conversation and entry. Sort matches by time and group within one conversation, no more than three hits and no more than twenty minutes from the first hit. Order groups by their last hit. These are heuristics over the returned sample: intervening messages may be absent, and the same query may yield different groups later. They are not stable episode IDs.

Preview title, source coordinates, role, UTC time and up to 320 Unicode code points per snippet. A role is not a verified personal identity. JSON quoting keeps multiline excerpts distinct; a warning marks them as untrusted history. This does not neutralize prompt injection. Open the source to check context. A link is not a grant. A draft insertion is a deliberate copy, not a live reference. Treat drafts, sent copies and their own future search hits as separate disclosures.

## Shipped boundary: 0.2 — agent recall

`Permission` is an owner-only server object keyed by destination session. It holds the owner's native `SessionSearch` reference. Only a deliberate enable action registers a temporary search capability. The worker does not receive that reference. Its separate `Recall` endpoint derives the session from the authenticated worker principal, not the query. No private database, worker impersonation or Pi Roam patch is required.

The main agent can call `local__continuum__memory__search({query: "violet lighthouse"})` through Code Mode. Use a few distinctive words. Punctuation is treated as spacing. Each activation accepts 20 searches (including failed attempts), each with 3–120 characters and at least three letters or digits. Up to 30 matches are retrieved before excluding the destination; this may leave no matches. At most three recent groups of up to three excerpts are returned. This is lexical retrieval: an empty result is inconclusive. The tool namespace adds a short description to the model's available tools, not a history preload.

Results distinguish ready, off, invalid, limited and unavailable. Revoking removes the capability and an in-flight lookup must still match the same capability after search. Re-enabling cannot revive an earlier lookup. The server drops the grant on disposal of the owner object; multiple views may share it. No durable opt-in. The tests use two synthetic sessions, a scripted model and the real search indexer, plus a separate browser test of the control.

## Next experiments, not installed features

1. **Finer scope.** Explore named source sets, destination audience changes, exclusions and deletion semantics. Recheck access at retrieval. Do not equate project similarity with permission. Explore a supported agent interface for search, reading cited passages, related episodes and timelines. A person's search API is not that interface.
2. **Better episodes.** Compare simple lexical retrieval with semantic segmentation on consented examples before adding embeddings. Keep provenance and derivations separate. Track author, date, scope, evidence, uncertainty and supersession. Distinguish an observation, an assertion, a proposal, a conditional intention and a confirmed decision. Avoid counting repeated quotations as independent evidence.
3. **Progressive recall.** Keep most history latent. Activate a small candidate set outside working context. Try zero tokens when irrelevant, 50–150 for hints, 150–500 for findings and 500–2,000 for passages on demand. These are experimental budgets, not measured savings. Suppress repeats and allow a fresh start. Explain why a hint surfaced.
4. **Reflection.** Only after useful retrieval, test incremental background comparison for contradictions, emerging patterns and unresolved opportunities. Make every interpretation inspectable, correctable and removable. Reflection proposes; it never executes an old instruction.

## Evidence to collect

Start with synthetic or explicitly approved examples. Include paraphrases, rejected alternatives, reversals, unrelated projects, a revoked source and a question with no answer. Check ranking, missed evidence, false reminders, attribution and chronological accuracy. Test rapid query changes, permission denial, a missing link provider, mobile layout and closing without insertion. Never use private transcripts as public test fixtures.

Compare against ordinary search and a curated wiki on the same questions. Measure latency, active context, total processing cost including background work, and effort for the person. Ask whether unexpected connections changed the outcome. A lower prompt count alone is not a reason to retire an existing workflow.
