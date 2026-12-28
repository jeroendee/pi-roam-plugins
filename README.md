# Pi Roam Plugins

Persoonlijke Pi Roam-plugins. Elke map onder `plugins/` is een zelfstandige lokale pluginbron. Er is geen npm-publicatie nodig.

| Plugin | Functie | Vereist |
| --- | --- | --- |
| [Eigen avatar](plugins/avatar/) | Toon je eigen foto in plaats van je initiaal op Home, in je profiel en bij je account. | Pi Roam 1.12, `pi.chrome` |
| [Tailscale Machines](plugins/tailscale/) | Ontdek Tailscale SSH-machines, test de verbinding en voeg ze toe als SSH-host. | Pi Roam 1.12, `pi.ssh`, Tailscale CLI, OpenSSH |

## Eén plugin installeren

Kloon de private repository eenmalig op de machine waar Pi Roam draait. Gebruik een GitHub-account met toegang.

```sh
gh repo clone jeroendee/pi-roam-plugins ~/pi-roam-plugins
pi-roam plugin install ~/pi-roam-plugins/plugins/tailscale
```

Voor Eigen avatar gebruik je `pi-roam plugin install ~/pi-roam-plugins/plugins/avatar` in plaats van het Tailscale-commando.

Geen `pi-roam` in je PATH? Kies op de Plugins-pagina **Add plugin** en geef het volledige lokale pad van de submap op. Installeer dezelfde plugin niet ook via een andere bron. De bovenliggende map declareert de hele collectie via `chord.plugins`.

## Bijwerken

```sh
cd ~/pi-roam-plugins
git pull --ff-only
pi-roam apply
```

Of gebruik **Apply** in Pi Roam na het ophalen van de wijzigingen. De checkout bevat alle plugins, maar alleen geregistreerde bronnen worden geladen. Ontwikkel en test elke plugin in zijn eigen map; commit geen lokale configuratie of geheimen.
