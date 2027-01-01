# Continuum

Bring a piece of a past conversation into a new one. **Recall** searches as the signed-in person, shows the source of each excerpt and inserts only the selected preview into the draft. It never presses Send.

## Install

From the repository root, with Pi Roam 1.12, `pi.search`, `pi.transcript` and a transcript link provider such as Coding:

```sh
pi-roam plugin install "$PWD/plugins/continuum"
```

Register only once. This version uses Pi Roam's proposed `/v1/search` contract. Check compatibility after upgrades. No model, additional database or API key is required.

## Try it

1. In a private test session, send a distinctive phrase such as `violet lighthouse`. Later send a correction. Keep the session or archive it; do not delete it.
2. In another private session, choose **Recall** below the composer. Enter the phrase. Search runs after you pause typing.
3. Compare the preview with **Open original**. The excerpt may omit context or the correction. Closing the dialog should leave the draft alone.
4. Choose **Insert into draft**. Check the source IDs, title, quotes and destination audience. Edit or discard the draft before sending. A sent message is a new copy, potentially visible to other people and the model provider. Deleting the source does not retract that copy.

Results cover up to 30 indexed matches across sessions you can read, potentially including the current session. An archived session keeps indexed text; unindexed messages may require reopening the session. User and assistant text is not a full record of tools or evidence. No results does not mean no discussion.

This is deliberate, person-mediated recall. There is no agent-wide search permission, automatic recall, background synthesis or permanent plugin archive. See [design and vocabulary](doc/design.md) and [implementation and evaluation](doc/engineering.md).

## Check

With Node 26, run `node --test test/*.test.ts` here and `pi-roam plugin check .` at the repository root. The unit tests cover grouping and quoting; run the two-session exercise separately for the UI.
