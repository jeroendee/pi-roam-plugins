# Tailscale Machines

Open in Pi Roam **Settings → Things → New → Tailscale Machines**. Kies bij voorkeur een privéproject; Global maakt de aangemaakte host beschikbaar volgens de rechten van Global en onderliggende plekken. Geef de instelling een naam, open die en klik op **Machines ophalen**. Controleer gebruiker en IP, kies **Test SSH** en bevestig met **Voeg … toe**. Selecteer de host en werkmap in de sessie. Registratie start geen externe Pi Roam-sessie.

## Hoe het werkt

- `contract.ts` declareert de instelling. `server.ts` controleert per actie of de aanvrager een menselijke eigenaar is. Geen agenttools of opgeslagen netwerklijst.
- `discovery.ts` leest lokaal `tailscale status --json` op aanvraag. Alleen IPv4-peers in 100.64.0.0/10 met een via Tailscale gepubliceerde Ed25519-hostsleutel verschijnen. Geen poortscan. De test leest de lijst opnieuw en voert uitsluitend `true` uit via OpenSSH met vastgezette hostsleutel, zonder persoonlijke sleutels of wachtwoord. Interactieve Tailscale-herauthenticatie kan een afzonderlijke login vereisen.
- `web.tsx` laat de gebruiker na de test een gewone `pi.ssh.host` maken met het geteste IP, poort 22, de host key en systeem-SSH. De host blijft zelfstandig bestaan na verwijdering van deze plugin. Er is geen synchronisatie of controle op eerder toegevoegde hosts na heropenen. Beheer bestaande hosts via Machines.

## Ontwikkelen

Pi Roam 1.12.0, Node 26.15.1+, Tailscale CLI en OpenSSH op macOS. `npm ci --ignore-scripts`, `npm run check`, `npm test`. Installeer de map als lokale pluginbron. Gebruik Apply na wijzigingen.
