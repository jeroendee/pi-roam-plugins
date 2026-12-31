# Pi Roam Plugins

Persoonlijke Pi Roam-plugins. Elke map onder `plugins/` is een zelfstandige lokale pluginbron. Er is geen npm-publicatie nodig.

| Plugin | Functie | Vereist |
| --- | --- | --- |
| [Cybertron](plugins/cybertron/) | Bekijk het CPU-, geheugen- en schijfgebruik van de server op één scherm. | Pi Roam 1.12, `pi.home`, Linux en toegang als eigenaar |
| [Eigen avatar](plugins/avatar/) | Toon je eigen foto in plaats van je initiaal op Home, in je profiel en bij je account. | Pi Roam 1.12, `pi.chrome` |
| [Journal](plugins/journal/) | Bewaar notities in SilverBullet. Kies Light, Dark of Auto. Op mobiel vult Summarize de hele breedte. Bekijk en bewerk eerst een korte Nederlandse samenvatting van een artikel, YouTube-video of X-post. Als een samenvatting niet zinvol is, kan Journal de bron beschrijven met behulp van de inleiding. Bij een mislukte nieuwe poging blijft de vorige tekst staan. | Pi Roam 1.12, `pi.home`, eigenaarstoegang en een SilverBullet-API-token. Voor samenvattingen: een modelprovider en voor YouTube ook `yt-dlp`. |
| [Tailscale Machines](plugins/tailscale/) | Ontdek Tailscale SSH-machines, test de verbinding en voeg ze toe als SSH-host. | Pi Roam 1.12, `pi.ssh`, Tailscale CLI, OpenSSH |
| [TL;DR](plugins/tldr/) | Vat openbare HTTPS-artikelen samen in de taal van het artikel. Bij twijfel gebruikt TL;DR Engels. Kies het model en de taal onder de URL. Klap de geschiedenis in om rustig te lezen. Kies System, Light of Dark. TL;DR bewaart het sitepictogram bij je geschiedenis. Verwijder afzonderlijke samenvattingen uit je geschiedenis. | Pi Roam 1.12, `pi.home`, `pi.sessions`, `pi.harness`, `pi.providers`, Node.js 26.15.1, een ingesteld AI-model en toegang als eigenaar |

## Eén plugin installeren

Kloon de private repository eenmalig op de machine waar Pi Roam draait. Gebruik een GitHub-account met toegang.

```sh
gh repo clone jeroendee/pi-roam-plugins ~/pi-roam-plugins
cd ~/pi-roam-plugins
```

Kies één plugin uit de tabel. Kies je TL;DR? Volg dan de [installatiestappen](plugins/tldr/README.md#install).

Kies je Journal? Volg dan de [configuratiestappen](plugins/journal/README.md#setup).

Gebruik voor andere plugins de mapnaam uit de link in de tabel. Vervang bijvoorbeeld voor Eigen avatar `tailscale` door `avatar`:

```sh
pi-roam plugin install ~/pi-roam-plugins/plugins/tailscale
```

Geen `pi-roam` in je PATH? Kies op de Plugins-pagina **Add plugin** en geef het volledige lokale pad van de submap op. Installeer dezelfde plugin niet ook via een andere bron. De bovenliggende map declareert de hele collectie via `chord.plugins`.

## Bijwerken

```sh
cd ~/pi-roam-plugins
git pull --ff-only
```

Gebruik je Journal? Installeer alleen de [runtimepakketten](plugins/journal/README.md#setup) opnieuw voordat je de wijziging toepast.

Gebruik je TL;DR? Voer dan eerst de [stappen voor `cd` en `npm ci`](plugins/tldr/README.md#install) uit.
Voer daarna `pi-roam apply` uit of kies **Apply** in Pi Roam.

De checkout bevat alle plugins, maar alleen geregistreerde bronnen worden geladen. Ontwikkel en test elke plugin in zijn eigen map; commit geen lokale configuratie of geheimen.
