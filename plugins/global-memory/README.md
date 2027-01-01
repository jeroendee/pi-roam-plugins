# Global memory

This plugin adds a `global-memory` section to the system prompt of each agent that uses the Pi Roam harness.
It reads [the public instructions](https://llmmd.nl/memory/memory.md) when the conversation has no successful section yet.
It reuses the section while Pi Roam retains it. Start a new conversation to get changes.

**Trust:** Enable this plugin only if you trust the publisher. The publisher can change instructions for all agents on this installation.
The worker sends a fixed HTTPS GET without chat content. It does not follow redirects.

## Install

From the repository root, run:

```sh
pi-roam plugin install "$PWD/plugins/global-memory"
```

If Pi Roam requests it, select **Apply**. To disable the plugin, switch off **Global memory** in **Plugins**. Apply the change.

## Failure handling

The worker requires HTTP 200 at the exact URL and UTF-8 Markdown of at most 64 KiB.
The first nonblank line must be `# Global memory`. At least one level-two heading must have instruction text below it.
The request times out after 10 seconds.

On failure, the section tells the agent to stop and report the URL and reason. This instruction does not block the runtime.
The worker retries on the next model request. It does not use a backup copy.

## Test

Use Node.js 26. Run `node --test test/memory.test.ts` from this folder.
For the live test, make Pi Roam 1.12 available as a peer dependency. Run:

```sh
node --import @earendil-works/pi-roam/v1/testing/register --test test/harness.test.ts
```

The test uses the real worker and a scripted model. It compares two prompts with the full public document.
