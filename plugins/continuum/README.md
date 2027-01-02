# Continuum

Bring a piece of a past conversation into a new one. **Recall** searches as the signed-in person, shows the source of each excerpt and inserts only the selected preview into the draft. It never presses Send.

## Install

From the repository root, with Pi Roam 1.12, `pi.search`, `pi.transcript` and a transcript link provider such as Coding:

```sh
pi-roam plugin install "$PWD/plugins/continuum"
```

Register only once. This version uses Pi Roam's proposed `/v1/search` contract. Check compatibility after upgrades. No extra model, database or API key is required.

## Try it

1. In a private test session, send a distinctive phrase such as `violet lighthouse`. Later send a correction. Keep the session or archive it; do not delete it.
2. In another private session, choose **Recall** below the composer. Enter the phrase. Search runs after you pause typing.
3. Compare the preview with **Open original**. The excerpt may omit context or the correction. Closing the dialog should leave the draft alone.
4. Choose **Insert into draft**. Check the source IDs, title, quotes and destination audience. Edit or discard the draft before sending. A sent message is a new copy, potentially visible to other people and the model provider. Deleting the source does not retract that copy.

Results cover up to 30 indexed matches across sessions you can read, potentially including the current session. An archived session keeps indexed text; unindexed messages may require reopening the session. User and assistant text is not a full record of tools or evidence. No results does not mean no discussion.

## Agent recall (0.2)

In a trusted **destination** session open **Recall → Enable agent recall for this session** as the Pi owner. Close the dialog, not the session. **Recall · Agent on** marks the grant. Ask a historical question, for example “Why did we defer the violet lighthouse move?” The agent can choose its own searches without another click. This is a tool, not automatic injection or guaranteed recall. The agent can use `local__continuum__memory__search` in Code Mode.

This shares bounded excerpts from **all sessions you can read**, not just the current project or your own messages. Use only in private sessions with a trusted agent and model provider. A malicious instruction can induce an unwanted search. Tool output may be retained and visible to session readers. There is no per-source exclusion list. The tool is offered to top-level conversations, not subagents; the underlying permission covers the session worker.

Use **Recall → Turn off agent recall** to revoke immediately. Closing the dialog alone keeps the grant. The permission is held by the composer, not saved as a preference. Leaving the session can turn it off when the last owner view releases its reference; another tab may keep it alive. Recheck after reconnect or restart. Turning off cannot retract earlier results. Each activation allows up to 20 attempts. To renew, turn off and on again.

There is no background synthesis or permanent plugin archive. See [design and vocabulary](doc/design.md) and [implementation and evaluation](doc/engineering.md).

## Check

With Node 26, run `node --test test/episodes.test.ts test/grant.test.ts` here and `pi-roam plugin check .` at the repository root. For isolated integration tests with the matching Pi Roam 1.12 peer available in Node’s module resolution path and Chromium installed:

```sh
PI_ROAM_BROWSER_TESTS=1 node --import @earendil-works/pi-roam/v1/testing/register --test test/recall.test.ts test/composer.test.ts
```

The scripted model tests the actual worker and delegated search across synthetic sessions, not model judgment. The browser test exercises the owner switch.
