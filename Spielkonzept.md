# Aufbauspiel: Konzept und Startauftrag

Dieses Dokument ist der Startauftrag für Claude Code. Es fasst alle bisherigen Entscheidungen zusammen. Bitte zuerst lesen, dann mit Etappe 1 beginnen.

## 1. Vision

Ein Aufbauspiel im Stil von Anno 1800, mit leichtem historischem Hintergrund. Der Spieler baut Gebiete aus (Inseln oder abgeschlossene Täler), versorgt Bewohner und handelt zwischen den Gebieten. Eine Insel und ein Alpental sind spielerisch dasselbe: abgeschlossen, mit eigenen Ressourcen, Kontakt nach aussen nur über wenige Wege. Der Handel ist das Herzstück. Krieg kommt ganz zuletzt.

## 2. Technik

- Browser-Spiel mit HTML und JavaScript, keine schweren Frameworks ohne Grund.
- Später per Electron als Mac- und Windows-App verpackbar (eventuell Steam).
- Hauptsächlich Maus und Tastatur (Rechtsklick, Mausrad, Tastenkürzel). Touch fürs iPad ist ein Bonus und bestimmt das Design nicht.
- Spielregeln und Darstellung sauber trennen. Die Spiellogik soll ohne Grafik laufen und testbar sein.

## 3. Architekturregeln (wichtig)

1. **Weltkarte statt Einzelinsel.** Schon die erste Version ist eine Weltkarte (Meer) mit einer einzigen Insel. Jede Insel hat einen eigenen Seed. Weitere Inseln sind später nur zusätzliche Einträge.
2. **Regionen als Daten, nicht als Code.** Eine Region ist ein Datensatz mit Inseln, Klima, Rohstoffen und Waren. Das Spiel kennt nur: Regionen haben Inseln, Inseln haben Rohstoffe.
3. **Forschung als Daten.** Jeder Eintrag nennt Kosten, Voraussetzungen und Freischaltungen.
4. **Zeitalter und Ereignisse als Daten.** Neue Einträge dürfen das Spiel nicht umschreiben.
5. **Waren, Gebäude und Bevölkerungsstufen ebenfalls als Daten** (z. B. JSON), nicht fest im Code.
6. **Gebiete und Verbindungen allgemein halten.** Ein Gebiet ist eine Insel oder ein Tal. Eine Verbindung ist ein Seeweg, ein Saumpfad oder ein Pass. Das Transportmittel ist ein Schiff, ein Säumer mit Maultieren, später Karren oder Bahn. Im Code heisst es also Gebiet, Verbindung und Transportmittel, nicht Insel, Seeweg und Schiff.
7. **Sprachregionen als spätere historische Ebene.** Gebiete können einer Sprachgemeinschaft angehören (Deutsch, Französisch, Italienisch, Rätoromanisch). Das wird als Daten vorbereitet, aber erst in einer späteren Etappe gefüllt.
8. **Zwei Spielmodi mit denselben Spielregeln.** Nur die Kartendaten unterscheiden sich (siehe Abschnitt 8).

## 4. Kartengenerierung

- Beim Start eines neuen Spiels wird die Insel zufällig generiert.
- Ein gespeicherter Seed erzeugt dieselbe Karte erneut.
- Regeln: Wald eher im Inneren, Fisch nur an der Küste, Lehm bevorzugt an Flüssen oder Hängen, Ackerboden in flachen Bereichen.
- **Fairness-Prüfung nach der Generierung:** In Startnähe müssen mindestens Holz, Ackerboden und Küste vorhanden sein. Sonst neu würfeln.

Rohstoffe auf der Karte: Wald (Holz), Lehm, Ackerboden (Kartoffeln, später Weizen und Hopfen), Küste (Fisch), Stein im Gebirge.

## 5. Wirtschaft (Anno-Logik)

- Gebäude produzieren, sobald sie ihre Eingangswaren haben. Waren fliessen unsichtbar über Lager und Wege. Sichtbare Träger (Siedler-Stil) sind später nur Optik.
- Bevölkerungsstufen: Bewohner verlangen Waren. Sind die Bedürfnisse erfüllt, steigen sie auf.
- Baumaterial je Stufe:
  - **Stufe 1:** Holz und etwas Geld.
  - **Stufe 2:** Ziegel (Lehmgrube, Ziegelei) und Bretter (Sägewerk).
- Bedürfnisse Stufe 1: Fisch, Schnaps (aus Kartoffeln) und Baumaterial.
- Gebäude Stufe 1: Holzfäller, Fischer, Kartoffelfeld, Brennerei, einfaches Wohnhaus.
- Offen: Weizen, Mühle, Bäckerei (Brot), Hopfen und Bier. Höhere Stufen werden erst festgelegt, wenn Stufe 1 spielbar ist.

## 6. Gebiete, Verbindungen, Handel

Der Text unten sagt "Insel" und "Schiff" und meint allgemein Gebiet und Transportmittel (siehe Architekturregel 6). Passende Waren für Täler: Alpkäse, Holz, Salz, Eisen, Vieh, Wein aus dem Süden.

- Am Anfang hat der Spieler nur ein kleines Boot. Andere Inseln liegen auf der Weltkarte versteckt oder abgedunkelt und werden entdeckt.
- Inseln haben unterschiedliche Eigenschaften. Beispiel: Die Startinsel hat Holz und Ackerboden, aber keinen Lehm. Lehm gibt es nur auf einer anderen Insel, damit Handel nötig wird.
- Handelsrouten zwischen Inseln sind der Kern des Spiels.
- Krieg gegen andere kommt ganz am Schluss.

## 7. Forschung und Zeitalter

- Forschungsbaum: Jede Forschung kostet Geld oder Waren, dauert und schaltet Neues frei (Gebäude, Schiffe, Rohstoffe, bessere Häuser).
- Häuser entwickeln sich in Zeitaltern: Holzhütten, Fachwerk, Ziegelhäuser, später Fabriken und Dampfschiffe. Beim Zeitalterwechsel wird die Hausgrafik getauscht.

## 8. Historischer Hintergrund

- Lockerer Weg als Grundlage: echte Epochen (Mittelalter, Frühe Neuzeit, Industrialisierung) und echte Erfindungen (z. B. Buchdruck, Dampfmaschine).
- Später als Erweiterung: konkrete Szenarien (z. B. Schweiz im Spätmittelalter, Dreissigjähriger Krieg) mit festen Ereignissen.
- Historische Fakten und Jahreszahlen vor dem Einbau prüfen, nicht aus dem Gedächtnis übernehmen.
- Die Schweiz ist ein Binnenland. Ihr historischer Handel lief über Pässe, Säumer und Märkte (z. B. Gotthard), nicht über Seewege. Deshalb sind Gebiete und Verbindungen allgemein gehalten.
- Seehandel-Szenarien (z. B. Hanse, Entdeckungszeit) bleiben mit Inseln und Schiffen möglich. Der Dreissigjährige Krieg ist als Ereignisrahmen denkbar (Plünderung, Seuchen, Handelssperren). Ob er zum Handelskonzept passt, wird bei den Szenarien im Detail geklärt.
- Historischer Faden: Täler mit verschiedenen Sprachgemeinschaften, die Handel treiben und sich dabei entwickeln. Fokus auf die Sprachregionen der Schweiz und wie sie sich entwickelt haben. Das muss vor dem Einbau sorgfältig recherchiert werden.

## 8a. Spielmodi

1. **Freier Modus (zuerst bauen):** Zufällig generierte Karten. Das Spiel würfelt Gebiete, Rohstoffe und Gegebenheiten.
2. **Historische Kampagne (später):** Handgebaute, vereinfachte Schweizer Karte mit Tälern, Pässen und Siedlungen, dazu feste historische Ereignisse und Sprachregionen. Das ist deutlich mehr Recherche- und Bauaufwand und kommt erst, wenn die Spielmechanik steht.

Beide Modi nutzen dieselben Spielregeln. Nur die Kartendaten unterscheiden sich.

## 9. Regionen (spät)

Nach dem Vorbild von Anno mehrere Regionen mit eigenen Rohstoffketten, zum Beispiel:
- Heimatregion: Holz, Lehm, Kartoffeln.
- Karibik: Rum, Baumwolle, Gold, Piraten.
- Polarregion: Eis, Pelze.
- Weitere Regionen (z. B. Afrika) möglich.
Der Wechsel zwischen Regionen geschieht über ein freigeschaltetes Schiff.

## 10. Störfaktoren und Ereignisse (spät)

Wilde Tiere, Unwetter, später historische Ereignisse (Pest, Missernte, Kriegsdurchzug, Handelssperre). Alles als Daten.

## 11. Etappenplan

1. Weltkarte mit einer Insel, Seed-Generator, Rohstoffverteilung, Fairness-Prüfung, Kamera mit Zoom und Verschieben.
2. Gebäude platzieren, Stufe-1-Wirtschaft (Holzfäller, Fischer, Kartoffelfeld, Brennerei, Wohnhaus), Bedürfnisse, Aufstieg.
3. Stufe 2: Lehmgrube, Ziegelei, Sägewerk.
4. Weitere Inseln, Boot und Schiffe, Entdeckung, Handelsrouten.
5. Forschungsbaum und Zeitalter.
6. Störfaktoren und Ereignisse.
7. Weitere Regionen.
8. Historische Schweizer Kampagne (handgebaute Karte, Pässe, Sprachregionen) und weitere Szenarien.
9. Krieg, Electron-Verpackung, Touch-Feinschliff.

Jede Etappe soll für sich spielbar sein.

## 12. Arbeitsregeln für Claude Code

- Sauberer, schlanker, verständlicher Code. Kein aufgeblähter Code.
- Wo sinnvoll Tests, vor allem für Spiellogik, Kartengenerierung und Wirtschaft.
- Vor dem Start von Etappe 1 kurz die Dateistruktur vorschlagen.
- Bei Unklarheiten nachfragen, statt zu raten.

## 13. Offene Punkte

- Genaue Bedürfnisse und Waren der höheren Bevölkerungsstufen.
- ~~Grafikstil (Pixel, Vektor, Isometrie).~~ Entschieden 23.12.2026: Draufsicht, Vektor (Canvas-Formen), verfeinern.
- Zeitalter nach der Industrialisierung: entschieden 23.12.2026, zwei weitere; Namen und Inhalte noch offen (mit Quellen).
- Spielname.
- Zuschnitt der Schweizer Karte (welche Täler und Pässe) und Recherche der Sprachregionen.
