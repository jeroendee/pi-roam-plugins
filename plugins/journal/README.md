# Journal

Open **Journal** on Pi Roam Home. Type or paste trusted Markdown. Select **Save** or press **Ctrl+Enter**. SilverBullet can run scripts in notes. Only paste content you trust.

## Unsaved drafts

You can switch to another view and return to Journal in the same Pi Roam window. The draft stays in memory for your account until you clear it or Journal confirms a save. If saving fails, return to Journal to retry. Switching views does not send the draft to SilverBullet. Save before closing or reloading the window. Other windows and devices do not share the draft.

## Install as a desktop app

The Home tile opens one fixed Journal item in Pi Roam. It contains no notes or credentials. Only Pi owners can use the editor. Older bookmarks still open the standalone app without the installation button.

1. In a browser, open **Home** and select **Journal**. Use the optional [Desktop apps plugin](https://github.com/badlogic/pi-roam-desktop-apps) for installation.
2. Select **Install as app** in the title bar. Check that the name is **Journal**.
3. Choose a connected computer, or select **Mac** or **Windows PC** under **Another computer**. Follow the instructions on your computer. Keep the command or installer private. It can sign you in as the owner.

The desktop window uses the same editor and server as the browser. It needs a connection to Pi Roam. Another computer must be able to reach the host name under **Global settings → Public address**. The desktop window can have separate local preferences.

## Color theme

The [Solarized editor](DESIGN.md) uses a magenta text cursor. Select **Light**, **Dark** or **Auto** at the top of Journal. **Auto** is the default. It follows changes to the device color scheme. Journal remembers your choice separately from other apps. Changing the theme does not change or save your draft.

## Review a Dutch summary

1. Paste a public HTTPS link. If you have several links, select one.
2. Open **Model** or the current model name. Search by model or provider. Use the arrow keys and Enter to choose, or Escape to close. Journal remembers this choice separately from your chat model.
3. Select **Summarize**. Journal inserts a linked title and a Dutch blockquote of up to three sentences in the draft.
4. Check the result. Use **Regenerate** for a new version or **Undo** to restore the link. Then edit the draft as needed.
5. Select **Save** only when the text is ready. You can also save a link without generating a summary.

For a collection, dashboard or tool, the model can describe the purpose of the source instead of summarizing individual items. If the article reader finds too little text, Journal uses the title, headings, page descriptions and short excerpts. On large collections, Journal also checks the paragraph directly after the main heading. The model must quote supporting text for a description. Journal checks that the quote occurs in the source. This check does not verify the interpretation. Review the draft before you save it.

If the source does not provide enough information, Journal keeps the link. You can still save it. A network or model failure does not trigger a second request.

If **Regenerate** fails, Journal keeps the previous preview. The message explains the problem. Journal can read a single JSON answer in a code block, a string, a one-item array or a `result` or `data` field. It can also join up to three sentences from a list. These checks do not make a second model request. Journal rejects plain prose and multiple answers.

For failed previews, Journal logs a reason code, not the URL, draft or response. This does not change the private session archive.

**Cancel**, editing or saving during generation discards the incoming result. The model request may still incur costs. If a source fails, the draft stays intact.

Use public links without sensitive parameters. Journal sends the selected URL to the Pi Roam server, not the surrounding notes. The model receives public source text and context such as headings and page descriptions. Journal excludes local agent instruction files (`AGENTS.md`) from its own model request. This does not change global settings or other sessions. A private, tool-free Pi Roam session retains the prompt and answer in the archive. Journal does not add a TL;DR history entry.

- Web pages: static UTF-8 HTML over public IPv4 HTTPS on port 443. Use direct links. Only redirects within the same origin work.
- YouTube: single videos with accessible Dutch or English captions. Journal sends the complete transcript up to 180,000 characters in one model request. After the transcript, Journal asks for one summary and one short quote. It checks that the quote occurs in the transcript. Only the summary appears in the draft. A matching quote does not guarantee accuracy. Longer transcripts can cost more to process. If captions are unavailable or exceed this limit, Journal can use the public video description instead. The preview tells you which source Journal used. This notice does not appear in the saved entry. Install `yt-dlp` on the Pi Roam server for this feature. We tested version 2026.12.06. Journal does not download the video.
- X: public post text available from X’s embed service. The author identifies posts without a title.

Each source response must fit within 2 MB. If the page text and context exceed 60,000 characters, Journal uses only the page context. Smaller models may have lower limits. Check the source if accuracy matters.

## Setup

Use Node.js 26, Pi Roam 1.12 and SilverBullet 3.0.1 with conditional HTTP writes. Enable `pi.home`, `pi.sessions`, `pi.harness` and `pi.providers`. All owners of this Pi can write to the same journal. Use a private Pi.

1. In the SilverBullet dashboard, select **Users**. Select an account with write access to the target space. Prefer a dedicated account with access only to that space.
2. Under **API tokens**, name the token. Select **Create token**. Keep the token private. The chat MCP sign-in does not configure this app.
3. Run `pi-roam paths`. Find the `data` directory for your Pi.
4. Create `journal.json` in that directory with mode `0600`. Use a private editor. Set `url` to the space URL, including its path prefix. Use HTTPS except for local tests on loopback.

```json
{"url":"https://notes.example.org/my-space/","token":"YOUR_API_TOKEN"}
```

5. From the repository root, install the runtime dependencies:

```sh
cd plugins/journal
npm ci --legacy-peer-deps --ignore-scripts
```

6. In that folder, run `pi-roam plugin install "$PWD"`. For an existing installation, run `pi-roam apply` instead.

Add a model provider in Global to enable summaries. Saving without a summary does not require a model.

The server reads the file on each save. Never commit it. The browser does not receive the token.

## Journal format

The app uses the browser’s local date and time at submission. It creates `Journal/YYYY-MM-DD.md` with `tags: journal`, a quoted `date` and this line after the YAML block:

```md
${widgets.commandButton("Add entry", "Journal: Add Entry")}
```

Keep this exact line as the first content after the metadata. Journal inserts `### HH:mm` and your text below it. It does not run the editor command. The app checks the file revision before writing. It reads the latest page again after a conflict.

If a save fails, select **Retry** without editing. Journal writes only the time heading and your text. It keeps retry IDs and counts for up to 512 recent submissions in server memory. Retry checks whether the number of matching entries increased. After a lost response, Journal cannot distinguish an identical entry from another client at the same time. New submissions can repeat the same text in the same minute.

Editing starts a new submission. A server restart or plugin reload clears retry history. If the result is uncertain, check SilverBullet before editing or retrying after a restart.

## Development

Run `npm test` with Node.js 26. Run `pi-roam plugin check .` from this folder.

The lockfile contains only runtime packages. Pi Roam supplies the peer dependency. Keep the development tools outside the installed plugin folder. For type checks, copy the plugin to a separate directory. Run these commands in the copy:

```sh
npm ci --legacy-peer-deps --ignore-scripts
npm install --no-save --legacy-peer-deps --ignore-scripts @earendil-works/pi-roam@1.12.0 @types/node@22.19.19 typescript@7.1.1-rc
npx tsc --noEmit
```
