# CLAUDE.md

Zu Beginn jeder Sitzung zuerst `Spielkonzept.md` vollständig lesen. Gesammelte, noch nicht entschiedene Ideen stehen in `Ideen.md`. Es ist die verbindliche Grundlage für dieses Projekt (Aufbauspiel im Stil von Anno 1800, Browser/JavaScript, später Electron).

## Wichtigste Regeln (Details in Spielkonzept.md)

- Architekturregeln in Abschnitt 3 einhalten: Spieldaten (Waren, Gebäude, Stufen, Regionen, Forschung, Ereignisse) als JSON-Daten, nicht im Code. Allgemeine Begriffe verwenden: Gebiet, Verbindung, Transportmittel.
- Spiellogik und Darstellung trennen. Die Logik läuft ohne Grafik und hat Tests.
- Schlanker, verständlicher Code. Keine schweren Frameworks ohne Grund.
- Kleine, saubere Commits.
- Etappenplan in Abschnitt 11 der Reihe nach. Jede Etappe ist für sich spielbar.
- Historische Fakten und Jahreszahlen nie aus dem Gedächtnis ergänzen. Offene Punkte (Abschnitt 13) nicht eigenmächtig entscheiden, sondern nachfragen.
- Bei Unklarheiten nachfragen statt raten.
- Kommunikation mit dem Nutzer auf Deutsch, ohne Floskeln.
- Schwächen immer festhalten: Jede Schwäche, die bei einer Arbeit auffällt oder dem Nutzer gemeldet wird, sofort in `Ideen.md` unter «Bekannte Schwächen» eintragen. Behobene Punkte dort streichen. So bleibt sichtbar, was offen ist, auch wenn die Arbeit woanders weitergeht.

## Getroffene Entscheide

- Lehm: Die Startinsel hat im freien Modus wenig Lehm (sonst wäre Etappe 3 vor Etappe 4 nicht spielbar). Mehr Lehm gibt es später auf anderen Gebieten.
- Code-Bezeichner auf Englisch, Oberfläche und Spieldaten-Namen auf Deutsch.
- Quadratisches Kachelraster, Darstellung von oben. Die Darstellung bleibt austauschbar (Isometrie später möglich).
- Flüsse vorerst nicht generiert; Lehm liegt an Hängen.
- Start ist ein Küstenplatz; die Fairness-Prüfung gilt im Umkreis von 12 Kacheln.
- Grössen: Startinsel ca. 80×80 Kacheln, Weltkarte 360×360 (in den Daten änderbar).
- Inseln (data/regions/home.json): Start, Lehminsel, Waldinsel (Gold), Nordinsel (Wald), Erzinsel (Eisen, Kohle, gebirgig), Ackerinsel (flach, viel Acker), Fischerinsel (klein, viel Fisch), Felseninsel (Kupfer, Zink, Zement), Händlerinsel. Ein Gebiet kann mit `terrainGeneration` einzelne Werte der Geländeerzeugung überschreiben.
- Scheitert die Fairness-Prüfung, wird ein Seed aus Seed und Versuchsnummer abgeleitet. Derselbe Seed ergibt immer dieselbe Karte.
- Aufstieg zu Stufe 2 kostet Ziegel und Bretter (seit Etappe 3).
- Freischaltung (seit Etappe 5): Gebäude mit `unlock.research` werden durch eine Forschung freigeschaltet. Eine Forschung wird ab einer Einwohnerzahl verfügbar und bleibt es (data/research.json).
- Forschung: Forschungspunkte entstehen in Forschungsgebäuden (Schreibstube: 2 Holz → 1 Punkt alle 120 s). Forschungen kosten nur Punkte. Zeitalter (data/eras.json): Mittelalter → Frühe Neuzeit per teurer Forschung; Namen aus dem Konzept, keine Jahreszahlen. Beim Zeitalterwechsel ändert sich die Hausfarbe. Punktekosten und Schwellen sind Platzhalter.
- Stufen: Bauern (Fisch, Schnaps), Bürger (dazu Brot), Arbeiter (dazu Bier, Wurst, Werkzeug), Handwerker (Stufe 4). Aufstieg Bürger → Arbeiter kostet Werkzeug und Ziegel und braucht die Forschung «Bergbau». Bier: Weizen → Mälzerei (Malz) + Hopfenfeld → Brauerei; Wurst: Schweinezucht → Metzgerei (Forschungen «Brauwesen», «Viehzucht», Frühe Neuzeit). Verbrauchsmengen sind Platzhalter.
- Gebäude haben eine Grundfläche (`size` in data/buildings.json, Position = linke obere Ecke), rechteckige lassen sich drehen. Rohstoff-Reichweite wird vom Gebäuderand gemessen. Gebäude brauchen eine Wegverbindung zu einem Lager. Alle Lager eines Gebiets teilen sich einen Vorrat.
- Spielstand: Die Karte wird nicht gespeichert, sondern aus dem Seed neu erzeugt. Ändert sich die Kartengenerierung oder das Speicherformat, `SAVE_VERSION` in src/core/save.js erhöhen.
- Bewohner: Grundbelegung, jedes erfüllte Bedürfnis erlaubt einen Teil der restlichen Bewohner. Nur verbundene Häuser werden versorgt und zahlen Steuern.
- Arbeitskräfte (wie Anno): Produktionsbetriebe brauchen `workers: { tier, count }` (data/buildings.json); öffentliche Gebäude nicht. Bewohner verbundener Häuser stellen Arbeitskräfte ihrer Stufe, gezählt je Insel (src/core/workforce.js). Fehlen Leute, arbeiten alle Betriebe dieser Stufe auf der Insel im Verhältnis langsamer; ohne Leute Status «Keine Arbeitskräfte». Zuordnung: Mittelalter → Bauern; Bergbau, Brauwesen, Viehzucht → Bürger; Münzwesen, Dampfkraft, Glas → Arbeiter; Textil, Seife → Handwerker (so entsteht keine Sackgasse beim Aufstieg). In den Tests abgeschaltet ausser mit `loadData({ workers: true })`. Mengen sind Platzhalter.
- Stilllegen: Betriebe (und die Werft) lassen sich stilllegen; sie arbeiten nicht und kosten den Anteil `pausedUpkeepShare` aus data/rules.json.
- Etappe 4: Mehrere Inseln mit festen Positionen in data/regions/home.json, unentdeckt bis ein Schiff in Sichtweite kommt. Besiedeln: Hafen auf einer entdeckten Insel, bezahlt aus der Ladung eines Schiffs in Anlegeweite (`dockRange`). Jede Insel hat ihren eigenen Vorrat. Eine Händlerinsel kauft und verkauft zu festen Preisen (Preise sind Platzhalter).
- Hafen, Lager, Anlegestelle: Man startet mit einem Hafen (Lager + 10 feste Bauern, die arbeiten und Steuern zahlen, aber keine Waren brauchen). Pro Insel genau ein Hafen; er lässt sich nicht abreissen. Neue Inseln besiedelt man mit einem Hafen. Lager erhöhen nur die Lagerkapazität und verbinden Wege wie der Hafen. Anlegestellen (1×1 an der Küste, beliebig viele) brauchen eine Wegverbindung; Schiffe legen am nächstgelegenen Hafen bzw. an der nächsten Anlegestelle an. Werte sind Platzhalter.
- Schiffe: Startboot (6 Kacheln/s); Handelsschiff 8 Kacheln/s; Handelsschiff aus der Werft (Forschung «Schiffbau», ab 100 Einwohnern). Fahren per Rechtsklick oder per Route. Schiffe haben Namen (data/shipNames.json, nächster freier Name; im Schiffsfenster änderbar). Routen sind eigene Einträge (`game.routes`, wie Anno) mit Name, Halten und Anweisungen je Ware («laden bis N» / «entladen»); eine Route kann mehrere Schiffe haben (`transport.routeId`, eigener nächster Halt `routeIndex`). Fenster «Handelsrouten» (Taste U) links neben Forschung. Rechtsklick-Fahrbefehl nimmt ein Schiff aus seiner Route. Halte lassen sich mit ↑/↓ umsortieren (`moveStop`). Mindestbestand je Insel und Ware (`game.reserves`, im Hafenfenster einstellbar): Schiffe laden nur, was darüber liegt, von Hand und auf Routen (`reserveOf` in src/core/trade.js). Spielstände der Versionen 9 und 10 werden übernommen (SAVE_VERSION 11). Laden und Entladen geschieht sofort.
- Händler: kauft und verkauft fast alle Waren (Ankauf unter Verkaufspreis), verkauft aber kein Golderz.
- Nebel (src/core/fog.js): Die ganze Karte liegt im Nebel, geteilt in Felder zu `fogCell` Kacheln (data/rules.json). Schiffe erkunden Felder in ihrer Sichtweite; der erkundete Bereich wird gespeichert. Eine Insel ist unsichtbar bis zur Entdeckung, dann ganz sichtbar. Der Nebel wird mit weichen Rändern gezeichnet; unentdeckte Inseln erscheinen als Meer (kein Nebelblock). Die Bauleiste graut Gebäude aus, die auf der angezeigten Insel grundsätzlich nicht gehen (zweiter Hafen, fehlendes Vorkommen; `territoryBlock` in src/core/game.js).
- Oberfläche: Kopfzeile zeigt nur Baumaterial; alle Waren in der aufklappbaren Übersicht (G) am linken Rand, das Forschungsfenster (T) rechts daneben (rückt nach links, wenn die Waren zu sind). Neben jeder Ware ein Pfeil mit der gemessenen Veränderung pro Minute über `trendWindow` Sekunden (data/rules.json, src/core/trend.js; nicht gespeichert). Das Gebäudefenster zeigt die Leistung pro Minute bei vollem Betrieb und jetzt (`productionRate` in src/core/economy.js). Fenster «Hilfe und Legende» (Taste I, src/ui/helpPanel.js) mit Reitern Spielablauf, Bevölkerung, Produktionsketten, Forschung, Waren, Gebäude (mit Schiffen), Legende, Tasten. Bei neuen Funktionen den Spielablauf, die Legende und die Tasten nachführen. Ketten und Tabellen werden aus den Daten berechnet (src/core/guide.js); nur der Spielablauf ist Handtext.
- Bauleiste nach Kategorien (data/categories.json, Feld `category` je Gebäude, höchstens 10 pro Kategorie). Q/E wechselt die Kategorie (bleibt nach Neuladen erhalten, localStorage `aufbauspiel.kategorie`), Ziffern wählen innerhalb der Kategorie, X = Abreissen.
- Kopieren (Taste C): Klick auf ein Gebäude oder Rechteck ziehen; alle berührten Gebäude (auch Wege) werden ein Bauplan (src/core/blueprint.js). R dreht ihn, Klick baut, jedes Gebäude kostet normal; die Vorschau zieht das Material der Reihe nach ab. Der Hafen wird nicht kopiert. Rechtsklick/Esc beendet.
- Industrialisierung (Forschung «Aufbruch in die Industrialisierung»): Stufe 4 Handwerker (wie Arbeiter ohne Werkzeug, dazu Arbeitskleidung, Seife; Aufstieg kostet Fenster und Ziegel, braucht «Glasherstellung»). Ketten: Maschinenfabrik (Stahl + Werkzeug → Dampfmaschine, «Dampfkraft»); Sandgrube an der Küste → Glashütte (Sand + Kohle) → Fensterwerkstatt (Glas + Bretter) («Glasherstellung»); Schaffarm → Weberei (Wolle → Arbeitskleidung, «Textilherstellung»); Schweine → Talgschmelze → Seifensiederei («Seifensieden»). Weberei und Seifensiederei kosten eine Dampfmaschine. Kategorie Industrie. Werte sind Platzhalter.
- Stufe 5 Ingenieure (Forschung «Betonbau»; Aufstieg kostet 2 Stahlbeton und 2 Fenster): Bedürfnisse der Handwerker plus Brillen, Glühbirnen, Taschenuhren, Nähmaschinen. Ketten (Kategorie Fabriken, Arbeitskräfte Handwerker): Kupfermine + Zinkmine → Messinghütte (Messing) → Brillenfabrik (Glas + Messing) («Messingguss»); Glühfadenfabrik (Kohle) → Glühbirnenfabrik (Glas + Glühfäden) («Glühlicht»); Goldschmelze (Golderz + Kohle → Goldbarren) → Uhrenwerkstatt (Glas + Goldbarren); Nähmaschinenfabrik (Stahl + Holz) («Feinmechanik»); Zementgrube → Betonwerk (Stahl + Zement → Stahlbeton) («Betonbau»). Kupfer, Zink (Gebirge) und Zement (Hügel) nur auf der neuen Felseninsel. Werte und Forschungsnamen sind Platzhalter. SAVE_VERSION bleibt 11: Jede Insel hat einen eigenen Seed, die bestehenden Inseln ändern sich nicht.
- Etappe 7 Schweiz (Planung, noch kein Code; Details in Ideen.md): echte zweite Karte (nicht ein Bereich der Seekarte); die Uhrenwerkstatt wandert in die Westschweiz, die Ware «Taschenuhren» bleibt; dieselbe Warenliste überall, aber getrennte Vorräte je Gebiet; in den Tälern arbeiten feste Leute des Handelspostens (wie die Bauern des Hafens); die Fahrt in die Schweiz wird in der Frühen Neuzeit per Forschung erreichbar.
- Grafik Stufe 1 (kein Grafikstil festgelegt): Formen nur mit Canvas-Befehlen in src/render/sprites.js, ab `DETAIL_ZOOM` (6 Pixel je Kachel). Vorkommen zeichnen sich nach `look` in data/resources.json (trees, furrows, fish, patch, sonst Gestein); Gebäudeform aus der Kategorie (farm = Feld, craft/industry/factories = Schornstein, Hafen/Lager/Anlegestelle = Holzplanken), überschreibbar mit `look` in data/buildings.json. Eigene Formen (src/render/buildingShapes.js) für `look`: mill, mine, pit, fisher, woodcutter, sawmill, brewery, distillery, warehouse, harbor, shipyard, fireStation, study; dazu in src/render/factoryShapes.js bakery, foundry, smithy und die Fabriken (Halle mit Sheddach, Schornstein und Erkennungszeichen im Hof: machineFactory, glassworks, windowMaker, weavingMill, tallowWorks, soapWorks, brassWorks, glassesFactory, filamentFactory, bulbFactory, goldSmelter, watchmaker, sewingFactory, concreteWorks); Kürzel dann klein oben links (ab Zoom 12). Mühlenflügel, Säge und Rauch bewegen sich nur, wenn der Betrieb läuft. Wasser einfarbig, Land mit vier Tönen je Kachel.
- Produktionstakt: Fortschritt wird nicht abgerundet; was über einen Arbeitsgang hinausgeht, zählt für den nächsten (exakte Taktzeiten).
- Metall (Frühe Neuzeit, Vorlage: Produktionsketten-PDF des Nutzers): Forschung «Bergbau» → Eisenmine, Kohlemine (Vorkommen im Gebirge), Giesserei (Eisenerz + Kohle → Stahl), Schmiede (Stahl → Werkzeug, Baumaterial). Forschung «Münzwesen» → Goldmine (langsam, 150 s), Münzprägerei (Golderz + Kohle → Münzen direkt in die Kasse). Startinsel: wenig Eisen und Kohle; Gold nur auf der Waldinsel. Gebäude späterer Zeitalter sind in der Bauleiste ausgeblendet. Werte sind Platzhalter.
- Ereignisse (Etappe 6, data/events.json): Sturm (Gebiet: Produktion und Schiffe langsamer), Wilde Tiere (Betrieb steht; Jäger in Reichweite verhindert), Missernte (Felder liefern weniger), Brand (Gebäude wird zerstört; Feuerwache in Reichweite löscht). Lager brennen nicht. Häufigkeit nach Schwierigkeit (data/difficulties.json, Friedlich = keine). Zufall aus dem Seed, Zustand wird gespeichert. In den Tests ist die Schwierigkeit Friedlich (tests/helpers.js). Werte sind Platzhalter.

## Begriffe (Deutsch → Code)

| Konzept | Code |
|---|---|
| Gebiet (Insel, Tal) | `territory` |
| Verbindung (Seeweg, Saumpfad, Pass) | `connection` |
| Transportmittel (Schiff, Säumer, Karren) | `transport` |
| Region | `region` |
| Rohstoff | `resource` |
| Ware | `good` |
| Gebäude | `building` |
| Bevölkerungsstufe | `tier` |
| Forschung | `research` |
| Zeitalter | `era` |
| Ereignis | `event` |

## Arbeiten im Projekt

- Tests: `npm test` (Node, eingebauter Test-Runner, keine Abhängigkeiten).
- Spiel starten: `npm start` (bzw. `python3 -m http.server 8000`), dann http://localhost:8000 öffnen.
- `src/core/` enthält nur Logik ohne DOM. `src/render/` und `src/input/` sind Darstellung und Eingabe.
