# TL;DR

Open **TL;DR** on Home as the Pi Roam owner. Paste a public HTTPS article URL. Use the controls below the URL to choose the model and language. Select a thinking level if the model offers one. Keep **Auto** or select **English** or **Dutch**. Click **Summarize**.

Try https://www.python.org/doc/essays/blurb/.

**Auto** detects the article language locally with TinyLD. If detection fails or the result is uncertain, TL;DR requests English. History shows the requested language. Each new summary starts in Auto mode.

The app remembers your model choice on this device. It does not change your session defaults. If a model disappears, select another one. Add providers in Global to make them available to new sessions there.

## Workspace Reader

Choose **System** to follow your device theme. Choose **Light** or **Dark** to override it in TL;DR. The app remembers your choice on this device.

Use the sidebar button next to **TL;DR** to hide or show history. On small screens, press Escape or tap outside history to close it.

## History

TL;DR saves each successful summary to your private history on the Pi Roam server. Select a title in the left sidebar to reopen it. On a small screen, select **Show history** first. Reopening a summary does not call the model provider.

When you save a summary or load a history page, TL;DR checks its local icon cache. For a missing icon, Pi Roam requests only `/favicon.ico` from the site. It sends no article path, cookies or referrer. TL;DR stores one PNG or ICO per user and site on the Pi Roam server. It removes the icon when you delete the last summary for that site. If the request fails, TL;DR shows a letter and waits at least 24 hours before trying again on a later load.

To remove one entry, select its trash icon. Check the title and time. Choose **Delete** to confirm. Choose **Cancel** to keep the entry. This deletes only the selected entry from your history. The archived Pi Roam session remains.

Select **New summary** (+) to start with an empty form. Select **Use this URL again** to reuse the link. A new request creates a separate entry. Use **Load older summaries** to see earlier entries.

History starts with version 0.3.0. It does not import old sessions. Each entry retains the full source URL, title, summary, takeaways, language, model name and time. Submit only public links without sensitive parameters. History has no automatic expiry.

## Data and access

Pi Roam sends the article text to the selected provider. Your plan or provider may charge for this request. The app does not need a separate API key. Each request uses a new private Pi Roam session. The agent cannot use tools. Pi Roam archives the session after the request. The archive retains the article text and response.

The reader supports public IPv4 addresses, HTTPS on port 443 and static UTF-8 HTML up to 2 MB. The article limit is 60,000 characters. Smaller models may have a shorter context window. Check the original article if accuracy matters.

## Upgrade from history version 1

Review the storage change before you apply this update. The new history format accepts language names beyond English and Dutch. It preserves existing entries. Older versions cannot open the upgraded store. For rollback, stop Pi Roam and copy its data directory before upgrading.

## Install

Use Node.js 26.15.1 and Pi Roam 1.12 with Home, Sessions, Harness and Providers. From the repository root, run:

```sh
cd plugins/tldr
npm ci --omit=dev --legacy-peer-deps --ignore-scripts
pi-roam plugin install "$PWD"
```

For an existing registration, use `pi-roam apply` instead of the last command. Do not register a second copy. Install development dependencies in a separate checkout. Pi Roam rejects a local source with a nested plugin directory.

## How the app works

- `plugin.json` declares the dependencies. `plugin.ts` defines the namespace.
- `web.tsx` registers the app and Home tile separately. It uses Pi Roam’s `ModelPicker`, `useSessionModels` and a stored page slot.
- `contract.ts` defines the owner-facing reader and the server-only worker method.
- `article.ts` checks each address and extracts text with Defuddle.
- `server.ts` creates a private session with the selected model. It reads the final answer and archives the session.
- `history.ts` stores summaries by person and returns the newest entries first.
- `worker.ts` checks the session model and disables tools before submitting text through `SessionHarness`.
- `summary.ts` builds the prompt and validates the response.

## Development

Run these commands in `plugins/tldr` in a development checkout:

```sh
npm ci --ignore-scripts
npm test
node --import @earendil-works/pi-roam/v1/testing/register --test migration.test.ts
npx tsc -p .
npx pi-roam plugin check .
```

For the integration test, use a separate runtime copy of the same revision with only production dependencies. Do not use a directory with a nested Pi Roam development installation. The test fetches a public Python article and uses Pi Roam’s test provider.

```sh
TLDR_ROOT=/absolute/path/to/runtime/tldr node --import @earendil-works/pi-roam/v1/testing/register --test integration.ts
```
