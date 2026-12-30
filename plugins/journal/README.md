# Journal

Open **Journal** on Pi Roam Home. Type or paste trusted Markdown. Select **Save** or press **Ctrl+Enter**. SilverBullet can run scripts in notes. Only paste content you trust.

## Setup

Use Pi Roam 1.12 with `pi.home` and SilverBullet 3.0.1 with conditional HTTP writes. All owners of this Pi can write to the same journal. Use a private Pi.

1. In the SilverBullet dashboard, select **Users**. Select an account with write access to the target space. Prefer a dedicated account with access only to that space.
2. Under **API tokens**, name the token. Select **Create token**. Keep the token private. The chat MCP sign-in does not configure this app.
3. Run `pi-roam paths`. Find the `data` directory for your Pi.
4. Create `journal.json` in that directory with mode `0600`. Use a private editor. Set `url` to the space URL, including its path prefix. Use HTTPS except for local tests on loopback.

```json
{"url":"https://notes.example.org/my-space/","token":"YOUR_API_TOKEN"}
```

5. From the repository root, run `pi-roam plugin install "$PWD/plugins/journal"`.

The server reads the file on each save. Never commit it. The browser does not receive the token.

## Journal format

The app uses the browser’s local date and time at submission. It creates `Journal/YYYY-MM-DD.md` with `tags: journal`, a quoted `date` and this line after the YAML block:

```md
${widgets.commandButton("Add entry", "Journal: Add Entry")}
```

Keep this exact line as the first content after the metadata. Journal inserts `### HH:mm` and your text below it. It does not run the editor command. The app checks the file revision before writing. It reads the latest page again after a conflict.

If a save fails, select **Retry** without editing. Journal writes only the time heading and your text. It keeps retry IDs and counts for up to 512 recent submissions in server memory. Retry checks whether the number of matching entries increased. After a lost response, Journal cannot distinguish an identical entry from another client at the same time. New submissions can repeat the same text in the same minute.

Editing starts a new submission. A server restart or plugin reload clears retry history. If the result is uncertain, check SilverBullet before editing or retrying after a restart. Leaving the app discards unsaved text.

## Checks

Run `node --test capture.test.ts` with Node.js 26. Run `pi-roam plugin check .` from this folder.
