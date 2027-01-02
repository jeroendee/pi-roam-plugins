# Pi Roam Plugins

Each folder under `plugins/` is a separate local plugin source for Pi Roam 1.12. You can install one plugin without publishing anything to npm.

| Plugin | What it does | Requirements |
| --- | --- | --- |
| [Continuum](plugins/continuum/README.md) | Recall earlier conversations with owner consent. The brain button shows live agent lookups and opens source history. | `pi.sessions`, `pi.harness`, `pi.search`, `pi.transcript`, transcript entry links |
| [Custom avatar](plugins/avatar/README.md) | Show a local profile photo instead of your initial. | `pi.chrome` |
| [Cybertron](plugins/cybertron/README.md) | Monitor server CPU, memory and disk usage. | `pi.home`, Linux, owner access |
| [Global memory](plugins/global-memory/README.md) | Load public instructions from llmmd.nl into each agent’s system prompt. | `pi.harness`, HTTPS access to llmmd.nl |
| [Journal](plugins/journal/README.md) | Save notes to SilverBullet in a [Solarized editor](plugins/journal/DESIGN.md) with searchable model selection. [Keep drafts while switching views](plugins/journal/README.md#unsaved-drafts). [Install Journal on macOS or Windows](plugins/journal/README.md#install-as-a-desktop-app) with Desktop apps. Review Dutch summaries of articles, YouTube videos and X posts before saving. | `pi.home`, `pi.sessions`, `pi.harness`, `pi.providers`, Node.js 26, owner access, SilverBullet API token. Summaries require a model provider. YouTube requires `yt-dlp`. Journal requests one summary for the full transcript (up to 180,000 characters). |
| [Tailscale Machines](plugins/tailscale/README.md) | Find Tailscale peers, test SSH connections and add hosts. | `pi.ssh`, Tailscale CLI, OpenSSH, owner access |
| [TL;DR](plugins/tldr/README.md) | Summarize public HTTPS articles in the source language or a language you choose. Browse saved summaries. | `pi.home`, `pi.sessions`, `pi.harness`, `pi.providers`, Node.js 26.15.1, a configured model, owner access |

## Install one plugin

Clone this public repository once on the machine that runs Pi Roam:

```sh
git clone https://github.com/jeroendee/pi-roam-plugins.git ~/pi-roam-plugins
cd ~/pi-roam-plugins
```

For **Journal**, follow the [Journal setup instructions](plugins/journal/README.md#setup) instead of the example below.
For **TL;DR**, follow the [TL;DR installation instructions](plugins/tldr/README.md#install) instead.

For **Custom avatar**, **Cybertron** or **Tailscale Machines**, use the plugin folder as the source.
This example installs Tailscale Machines. For another plugin, replace `tailscale` with `avatar` or `cybertron`.

```sh
pi-roam plugin install ~/pi-roam-plugins/plugins/tailscale
```

If `pi-roam` is not on your `PATH`, select **Add plugin** on the **Plugins** page. Enter the full path to the plugin folder.

Do not register the same plugin twice. The repository root declares the entire collection through `chord.plugins`. Pi Roam loads only the sources you register.

## Update installed plugins

```sh
cd ~/pi-roam-plugins
git pull --ff-only
```

Before you apply changes, refresh the dependencies for each installed plugin below. Start each procedure at the repository root.

- **Journal:** Run only the commands in [setup step 5](plugins/journal/README.md#setup).
- **TL;DR:** Run only the `cd` and `npm ci` commands in [Install](plugins/tldr/README.md#install).

Run `pi-roam apply` or select **Apply** in Pi Roam.

## Development

Develop and test each plugin in its own folder. Follow the instructions in its README. Write documentation in English. Keep exact interface labels and explain non-English labels in English. Never commit local configuration or secrets.
