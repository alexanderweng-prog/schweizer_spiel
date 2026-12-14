# Ideen und offene Vorhaben

Gesammelte Ideen aus den Gesprächen mit dem Nutzer. Noch nicht entschieden und nicht eingebaut.
Vor dem Umsetzen nachfragen. Erledigtes hier streichen und in CLAUDE.md unter «Getroffene Entscheide» eintragen.

## Grafik

Grafikstil ist ein offener Punkt (Spielkonzept Abschnitt 13). Die Darstellung steckt ganz in
`src/render/mapRenderer.js`. Ein Stilwechsel berührt Regeln und Tests nicht.

| Stufe | Was | Aufwand | Bemerkung |
|---|---|---|---|
| 1 | Bessere Formen ohne Bilddateien: Häuser mit Dach und Schatten, Felder mit Ackerreihen, Bäume als Kronen, weiche Küsten und Wellen, verbundene Wege, Gebäudeformen statt Buchstaben | klein bis mittel (1–2 Sitzungen) | Empfehlung für den Anfang. Legt keinen Stil fest. |
| 2 | Pixel-Grafik mit Bildern (Sprites) | Code mittel, Bilder gross | Rund 40 Gebäude, Gelände, Rohstoffe, Schiffe, dazu Varianten je Zeitalter. Bilder selbst zeichnen (Piskel, Aseprite), freie Pakete (Lizenz prüfen) oder KI-Bilder (einheitlicher Stil schwierig, kostet). |
| 3 | Isometrie (schräge Ansicht wie Anno) | gross | Koordinatenumrechnung, Klick-Erkennung, Zeichenreihenfolge, Kamera neu; alle Grafiken schräg. Lohnt sich nur mit gezeichneten Grafiken. |
| 4 | 3D | sehr gross | Bräuchte ein 3D-Framework (z. B. three.js). Widerspricht der Regel «keine schweren Frameworks». |

Zusätzlich, unabhängig vom Stil: Animationen (Rauch über Betrieben, Wellen, Kielwasser, sichtbare Träger auf Wegen).

Offene Frage: Wer zeichnet die Grafiken? Davon hängt die Wahl zwischen Pixel, Vektor und Isometrie ab.

## Konkurrenten

Nicht im Etappenplan. Grundlage vorhanden: Gebiete haben einen Besitzer (`owner`, z. B. Händlerinsel).

1. **Einfach (etwa eine Etappe, empfohlen):** Konkurrenten besiedeln mit der Zeit freie Inseln und wachsen nach festem Bauplan, ohne echte Rechnung. Sie handeln wie der Händler, mit Preisen je nach ihrem Vorrat. Gibt einen Wettlauf um die Inseln.
2. **Mittel:** Konkurrenten rechnen nach denselben Regeln wie der Spieler (Produktion, Bedürfnisse, Schiffe, Routen). Braucht eine Entscheidungslogik und viel Abstimmung.
3. **Schwer:** Diplomatie, Verträge, Inseln übernehmen. Gehört zum Krieg (Etappe 9).

Offen: Anzahl, Namen, ob sie dem Spieler freie Inseln wegnehmen dürfen, wo im Etappenplan.

## Etappe 7: Weitere Regionen (nächste Etappe laut Plan)

Beispiele aus dem Konzept: Karibik (Rum, Baumwolle, Gold, Piraten), Polarregion (Eis, Pelze), weitere möglich.

Nötig wären:
- eine zweite Regionsdatei,
- eine eigene Karte je Region mit Umschalten,
- eine Verbindung zwischen den Regionen (Schiff fährt eine Weile),
- Waren, die nur dort wachsen, mit Bedarf in der Heimat,
- eine Forschung, die die Fahrt freischaltet.

Offen:
- Welche Region zuerst?
- Welche Waren und Ketten (Produktionsketten-PDF des Nutzers)?
- Eigene Bevölkerungsstufen dort?
- Fahrtdauer und Voraussetzungen?
- Piraten jetzt oder erst mit dem Krieg?

## Probespielen und Abstimmung

Alle Mengen, Preise, Zeiten und Arbeitskräfte sind Platzhalter. Noch niemand hat bis zur Industrialisierung gespielt.
Ein Durchgang mit Notizen, wo es hakt oder zu lange dauert, wäre wertvoll.

## Bekannte Schwächen

- **Kopieren:**
  - Die Gesamtkosten werden nicht vorab geprüft (Vorschau grün, trotzdem kann Material ausgehen).
  - Kopierte Häuser sind wieder Stufe 1.
  - Lager werden mitkopiert.
- **Nebel:** verrät Lage und Grösse unentdeckter Inseln (dunkle Rechtecke).
- **Bauleiste:**
  - Sie zeigt Gebäude, die auf der aktuellen Insel nicht baubar sind (z. B. Minen ohne Gebirge).
  - Die gewählte Kategorie wird nicht gespeichert.
  - Kategorie «Werkstoffe» nähert sich der Grenze von 10 Gebäuden.
- **Stufe 4:** Handwerker-Häuser unterscheiden sich nur durch die Farbe.
- **Lange Fahrten:** auf der grossen Karte (Startboot quer über die Karte etwa 2 Minuten bei 1×, geschätzt).
- **Arbeitskräfte:**
  - Härterer Spielbeginn (zuerst Häuser bauen).
  - Neu besiedelte Inseln brauchen eigene Bewohner.
