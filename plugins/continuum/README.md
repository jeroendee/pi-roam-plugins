# Continuum

Bring a piece of a past conversation into a new one. **Recall** searches as the signed-in person, shows the source of each excerpt and inserts only the selected preview into the draft. It never presses Send.

## Install

From the repository root, with Pi Roam 1.12, `pi.preferences`, `pi.search`, `pi.transcript` and a transcript link provider such as Coding:

```sh
pi-roam plugin install "$PWD/plugins/continuum"
```

Register only once. This version uses Pi Roam's proposed `/v1/search` contract. Check compatibility after upgrades. No extra model, database or API key is required.

## Try it

1. In a private test session, send a distinctive phrase such as `violet lighthouse`. Later send a correction. You can leave the session, but do not archive it.
2. In another private session, click the **Recall** brain beside Share above the composer (below the field in other layouts). Enter the phrase. Search runs after you pause typing.
3. Compare the preview with **Open original**. The excerpt may omit context or the correction. Closing the dialog should leave the draft alone.
4. Choose **Insert into draft**. Check the source IDs, title, quotes and destination audience. Edit or discard the draft before sending. A sent message is a new copy, potentially visible to other people and the model provider. Deleting the source does not retract that copy.

Results cover up to 30 indexed matches per clue across sessions you can read, potentially including the current session. An idle worker can restart for a read. Archiving retains indexed text but blocks ordinary search and reading on Pi Roam 1.12. Restore an archived session yourself to make it accessible again. User and assistant text is not a full record of tools or evidence. No results does not mean no discussion.

## Personal memory (0.5)

Open **Recall → Agent recall · all sessions** or **Your preferences → Continuum · Agent recall**. Choose a mode as the Pi owner:

| Mode | When the agent can look up earlier conversations |
| --- | --- |
| **Manual** (default) | Choose **Enable agent recall for this session** in a private session. Use **Turn off agent recall** to revoke. Previous grants and references do not carry over from 0.4. |
| **Automatic** | Eligible private sessions with a live owner composer can activate without another click. **Pause in this session** persists across reconnects and restarts until you resume. The pause applies to Automatic only. |
| **Off** | Stop new agent lookups across sessions. You can still search and insert excerpts yourself. |

A **green brain** means a grant is live, not that any memory has been read. Closing the dialog does not revoke it. Another tab can keep it live. Automatic remembers a choice, not a credential. It does not enable unattended offline jobs, inject history, or guarantee that a model will search. After a reload, wait for the indicator before asking.

The agent tools check for direct owner input. Plugin-led or mixed runs, other people and delegated agents do not qualify. Agent search checks original messages across readable projects. It returns eligible owner inputs and assistant replies in identifiable owner turns. It can miss older replies, long tool sequences or ambiguous histories. Your own search in the dialog still uses Pi's broader index and may include automated messages. A technically identified sender is not necessarily the author of quoted text.

**Trust boundary:** Use only with trusted plugins, workers and model providers. This protects the agent tools, not against other software running in the same worker. Owner messages and replies can quote third parties, application data and tool results. Sharing the destination with other people, groups or outside agents blocks delegation but cannot retract prior disclosures. Source reads may wake workers. Results can remain in conversation history, model context or provider logs. Keep application processing in separate conversations. There is no per-source exclusion list.

One manual activation or one fixed automatic window per destination allows 60 attempts and 48,000 UTF-16 units of serialized reminders. Each clue or exploration read costs an attempt. Automatic windows last one hour in the running server plugin; reconnecting or pausing does not refill them. A server restart or plugin reload clears in-memory counters and references, not the preference or pauses.

### Historical exploration

Ask “Why did we defer the violet lighthouse move?” The agent can call `local__continuum__memory__search` in Code Mode.

Search finds candidates. `local__continuum__memory__explore` follows a returned reference, not an arbitrary message ID. Opening the source can start its worker. Ask for the original, its context and a source link. For example:

> What did we originally say about the lighthouse? Check the messages around it. Was this a decision or a suggestion? Link to the source.

The agent can read long messages in pages, see nearby quotes, sample the beginning and end of the matched conversation, or search for the same topic in other sessions. Related searches use words chosen by the agent, not embeddings. Citations are instance-relative Pi Coding paths, not public links. See [the exploration protocol](doc/engineering.md#03--historical-exploration).

There is no background synthesis or permanent plugin archive. See [design and vocabulary](doc/design.md) and [implementation and evaluation](doc/engineering.md).

## Check

With Node 26, run `node --test test/episodes.test.ts test/grant.test.ts` here and `pi-roam plugin check .` at the repository root. For isolated integration tests with the matching Pi Roam 1.12 peer available in Node’s module resolution path and Chromium installed:

```sh
PI_ROAM_BROWSER_TESTS=1 node --import @earendil-works/pi-roam/v1/testing/register --test test/*.test.ts
```

The scripted model tests the actual worker and delegated search across synthetic sessions, not model judgment. Chromium checks the owner switch and follows a citation to a real source message.

## Discovery (0.4)

Remember the subject but not the exact message? Try `lighthouse | downtime` in Recall. Unlike `lighthouse downtime`, this can find a question about a lighthouse followed by an answer about downtime. Look for **2 of 2 clues**. Separate up to three clues with `|`, with at least three letters or digits each. A partial match is still a lead. Proximity does not prove a connection.

Agents can use the same syntax (120 characters total). For long messages, ask the agent to find a passage around a particular phrase before reading whole pages. Verify the surrounding context before treating a quote as a decision. No automatic searches run in the background.

## Memory awareness (0.6)

When both Code Mode and the search tool are available, a short, fixed prompt section asks the model to consider earlier decisions, corrections and analogous work if they could change the answer. It asks the model to skip self-contained tasks. The cue does not contain history, indicate that permission is live, or run searches. Model behavior varies. **Off** still blocks agent retrieval; it does not remove the generic tool guidance.

An agent can request `format: "hint"` instead of full search results. Hints contain short historical excerpts and references, not conclusions. Use `explore` to check the original and look for corrections. With multiple clues, stronger coverage takes priority over unseen results. Use `order: "fresh"` to favor leads not yet shown in this activation. See [measurements and limitations](doc/engineering.md#06--memory-awareness).

## See what the agent looked up (0.7)

The brain pulses during agent lookups. Its badge counts successful calls during this activation, including searches with no matches. Zero hides the badge; above 999 it shows **999+**. Hover or open **Recall** for the exact total. **Recent agent lookups** lists only the last ten calls. Both reset when the activation ends. Expand the list to inspect sources by message number. A search returns leads; a message page, passage or sample returns source text. A citation check does not return the message body. None proves the model used the result.

Only the owner sees this list. It keeps temporary metadata (including abbreviated session titles and source coordinates), not queries or message bodies. Pause or disable agent recall to clear it. Closing the dialog does not clear it. Searching the dialog yourself does not add activity.
