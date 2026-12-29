# TL;DR

Open de tegel **TL;DR** op Home als eigenaar van Pi Roam. Plak een openbare HTTPS-link. Kies **Toon kernzinnen** voor maximaal drie zinnen in de brontaal. Voorbeeld: https://www.python.org/doc/essays/blurb/.

Wil je een Nederlandse samenvatting? Vink **Nederlandse AI-samenvatting** aan. Kies **Vat samen**. De server stuurt de artikeltekst naar OpenAI (`gpt-4.1-mini`, `store: false`). Dit kost API-tegoed. De server leest `OPENAI_API_KEY` uit zijn procesomgeving. Een Codex-login volstaat niet. Zet de sleutel nooit in de plugin.

## Installatie

Gebruik Node.js 26.15.1 en Pi Roam 1.12 op de server. Voer deze opdrachten uit vanaf de repositoryroot:

```sh
cd plugins/tldr
npm ci --omit=dev --legacy-peer-deps --ignore-scripts
pi-roam plugin install "$PWD"
```

Gebruik bij een bestaande registratie `pi-roam apply` in plaats van de laatste opdracht. Installeer geen tweede kopie. De productie-installatie laat de ontwikkelversie van Pi Roam weg. Pi Roam weigert een lokale bron met een geneste pluginmap.

## Zo werkt deze app

- `plugin.json` benoemt de plugin en vereist Home. `plugin.ts` maakt de gedeelde naamruimte.
- `contract.ts` geeft de app een ID en beschrijft de servermethode `read`.
- `web.tsx` registreert de pagina met `appView` en de tegel apart met `homePart`. `useHeld` verbindt de pagina met de server.
- `server.ts` beperkt de methode tot de eigenaar. `article.ts` controleert elk adres en haalt HTML op. Defuddle haalt de tekst uit de pagina.
- `summary.ts` selecteert lokaal zinnen op basis van terugkerende woorden. Alleen de AI-modus schrijft een nieuwe samenvatting. De plugin bewaart geen geschiedenis.

Deze proefversie ondersteunt openbare IPv4-adressen, HTTPS op poort 443 en statische UTF-8-HTML tot 2 MB. De AI-modus accepteert maximaal 60.000 tekens. Controleer het origineel bij twijfel. De selectie kan context missen.

## Ontwikkeling

Gebruik een aparte werkkopie voor de ontwikkelpakketten. Voer in `plugins/tldr` de volgende opdrachten uit:

```sh
npm ci --ignore-scripts
npm test
npx tsc -p .
npx pi-roam plugin check .
```

De AI-test gebruikt een nagebootst antwoord. Test de echte verbinding apart met een ingestelde sleutel.
