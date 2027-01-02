---
version: alpha
name: Journal
description: Solarized schrijfomgeving voor Pi Roam. Voorlopig ontwerp op basis van Journal 04.
colors:
  primary: "#2AA198"
  caret: "#D33682"
  light:
    surface: "#FDF6E3"
    on-surface: "#002B36"
    surface-container: "#EEE8D5"
    on-surface-variant: "#586E75"
    action: "#073642"
    on-action: "#FDF6E3"
  dark:
    surface: "#002B36"
    on-surface: "#EEE8D5"
    surface-container: "#073642"
    on-surface-variant: "#93A1A1"
    action: "#2AA198"
    on-action: "#002B36"
typography:
  writing:
    fontFamily: Georgia
    fontSize: 21px
    fontWeight: 400
    lineHeight: 1.2
  title:
    fontFamily: system-ui
    fontSize: 18px
    fontWeight: 600
  label:
    fontFamily: system-ui
    fontSize: 14px
    fontWeight: 500
  date:
    fontFamily: Georgia
    fontSize: 16px
rounded:
  none: 0px
spacing:
  chevron: 6px
  toolbar: 8px
  section: 24px
---

# Journal

## Overview

**Inhoud krijgt ruimte. Acties krijgen een eigen vlak.**

Journal is een plek om te schrijven. Bij het openen valt het oog op de notitie. Wie klaar is met schrijven, vindt de volgende stap op één vaste plek onder de tekst.

Dit is het voorlopige ontwerp voor Journal, gebaseerd op mockup 04. De maten zijn referentiewaarden uit de mockup. De kleurrollen, actiebalk en modelkiezer zijn kandidaten voor hergebruik in andere Pi Roam-apps. De bladspiegel en het serif-lettertype horen specifiek bij Journal.

## Colors

Gebruik Solarized. **Auto** volgt het apparaat; **Light** en **Dark** kiezen expliciet een thema. Een wissel laat de notitie, selectie en modelkeuze intact.

| Rol | Gebruik |
| --- | --- |
| `surface` / `on-surface` | Papier en hoofdtekst, ook in het zoekvenster. |
| `surface-container` | Actiebalk en gemarkeerde zoekrij. |
| `on-surface-variant` | Datum, aanbieder en ondersteunende tekst. |
| `action` / `on-action` | Achtergrond en volledige inhoud van Save, inclusief sneltoets. |
| `primary` | Cyaan voor het Journal-icoon, focuslijnen en actieve keuzes. |
| `caret` | Magenta uitsluitend voor de knipperende tekstcursor in notitie en zoekveld. |

Gebruik voor kleine tekst een inktkleur, geen cyaan. Maak selectie ook herkenbaar aan vorm of positie. Controleer in beide thema’s tekstcontrast (4,5:1 voor gewone tekst) en essentiële markeringen (3:1). Gebruik een contrasterende inktlijn voor toetsenbordfocus.

## Typography

Gebruik Georgia met een generieke serif als terugval voor de notitie. Gebruik regelhoogte 1,2 om de cursor op macOS ook op vervolgregels dicht bij de letterhoogte te houden. Ga bij een vensterbreedte tot 480 px naar 18 px. Gebruik de systeemletter voor bediening en titel. Zet de datum in cursief Georgia, met een komma na de weekdag: *Saturday, 2 January*. De toetsencombinatie gebruikt de systeemletter en een getekende pijl.

## Layout

Centreer één kolom van maximaal 780 px inclusief zijmarges binnen de kolom. Begin met 6% ruimte aan weerszijden. Houd titel, datum, tekst en buitenrand van de actiebalk links uitgelijnd.

1. Plaats linksboven het icoon en Journal, rechts de themakeuze. Sluit de kop af met een dunne lijn.
2. Laat 28–68 px vrij tot de datum, afhankelijk van de vensterhoogte. Begin de notitie 20 px onder de datum.
3. Laat 24 px tussen schrijfveld en actiebalk. Geef de balk rondom 8 px binnenruimte.
4. Verberg op smalle schermen eerst de sneltoetsaanduiding (tot 540 px). Kort lange modelnamen visueel af en laat acties zo nodig doorlopen op een tweede regel. Houd Save rechts en voorkom horizontaal scrollen.

## Elevation & Depth

Het schrijfveld ligt direct op het papier. Alleen de actiebalk krijgt permanent een tweede achtergrondkleur. De geopende modelkiezer ligt tijdelijk boven de inhoud, met een effen achtergrond en een rand van 1 px. Gebruik geen schaduwen of kleurverlopen.

## Shapes

Rechte lijnen, hoeken van 90° en een hoekstraal van 0 px. Gebruik dunne scheidingslijnen alleen waar ze een relatie verduidelijken. Teken kleine iconen als lijntekeningen op hun uiteindelijke weergavegrootte.

## Motion & Micro-interaction

Laat de tekstcursor op het systeemritme knipperen. Filter modellen direct tijdens het typen. Geef bij het samenvatten meteen tekstuele feedback en bied Cancel aan. Houd de actiebalk op zijn plaats wanneer een status verschijnt. Vermijd decoratieve animaties.

## Voice & Content Strategy

Houd de Engelse actielabels uit de mockup aan. Geef korte Engelse statusmeldingen met een concrete vervolgstap, bijvoorbeeld ‘Select a source link.’ Laat de permanente Markdown-waarschuwing onder de balk weg. Toon geen mockupnummer, fictieve modelnamen of demotekst in de app.

## Components

### Journal-icoon

Gebruik een gesloten dagboek met een verticale rug links en een ingesneden leeslint rechtsboven. Toon het in Pinned in dezelfde kleur en lijndikte als de naburige iconen. Gebruik in de app cyaan op 22 × 24 px. Het silhouet blijft gelijk.

### Schrijfveld

Toon bewerkbare Markdown zonder kaart, permanente rand of verticale accentlijn. Zorg bij toetsenbordbediening voor zichtbare focus. De magenta cursor markeert de invoegpositie, ook in het zoekveld.

### Actiebalk en Save

Groepeer **Model** en **Summarize** links. Plaats **Save** rechts als enige gevulde knop. Gebruik 40 px als uitgangshoogte. Plaats binnen diezelfde knop achter een dunne verticale lijn `Ctrl` en een getekende Enter-pijl van 19 × 18 px. Beide delen vormen één klikdoel. Ctrl+Enter blijft werken als de aanduiding verborgen is.

### Doorzoekbare modelkiezer

- Toon eerst Model, daarna de gekozen naam. Laat de knop met het label meegroeien. Zet de neerwaartse chevron altijd 6 px naast het label.
- Open een eigen paneel aan de kant met de meeste ruimte. Richtmaat: 356 px breed, met minimaal 12 px afstand tot de vensterrand. Geef het zoekveld direct focus.
- Zoek op model én aanbieder, ongeacht hoofdletters. Toon de naam links, de aanbieder rechts en het aantal resultaten onderaan. Laat alleen de lijst scrollen.
- Markeer de huidige keuze met een vinkje. Markeer de rij waarheen de gebruiker navigeert met een achtergrondvlak en een lijn links. Een andere rij aanwijzen verandert de keuze nog niet.
- Gebruik ↑ en ↓ om te navigeren, Enter om te kiezen en Escape om zonder wijziging te sluiten. Geef daarna de focus terug aan de knop. Ondersteun ook klikken en aanraken. Gebruik de toegankelijke rollen combobox, listbox en option.
- Toon bij nul treffers ‘No results. Try another search.’ Bewaar de huidige keuze.

### Samenvatten — voorlopig

In mockup 04 vervangt een gekoppelde titel met een Markdown-citaat de gekozen link. Regenerate maakt een nieuwe versie; Undo zet de link terug. Presenteer de selectie van een ander model nooit als toestemming om opnieuw te genereren.

**Open ontwerpvraag:** blijft het resultaat direct bewerkbaar in de notitie of krijgt het eerst een afzonderlijke voorvertoning? Behoud voorlopig de directe bewerking. De voorbeeldresultaten in de widget zeggen niets over de kwaliteit van een model.

## Do's and Don'ts

- Controleer de compositie met een lege notitie, lange tekst en een lange modelnaam. De schrijfplek blijft in alle drie de gevallen het belangrijkste element.
- Test beide thema’s met toetsenbord en aanraking. Controleer vooral het verschil tussen de gekozen en de gemarkeerde modelrij.
- Gebruik geen standaard selectiemenu, losse sneltoetshint of extra kaarten rond de notitie.
- Neem de principes pas over in een tweede Pi Roam-app nadat ze daar met echte inhoud zijn getoetst.
