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

**Stufe 1 umgesetzt** (src/render/sprites.js): Farbtöne je Kachel, Bäume, Ackerfurchen, Fische, Gestein, Gipfel, Wellen,
Satteldächer, Felder mit Scheune, Schornsteine mit Rauch, verbundene Wege, Schiffe mit Bug und Kielwasser.
Eigene Formen für die wichtigsten Gebäude (src/render/buildingShapes.js, Feld `look` in data/buildings.json).
Die Formen erscheinen ab Zoom 6 Pixel je Kachel, darunter bleiben einfache Flächen.

Zusätzlich, unabhängig vom Stil: Animationen (Rauch über Betrieben, Wellen, Kielwasser, sichtbare Träger auf Wegen).

Offene Frage: Wer zeichnet die Grafiken? Davon hängt die Wahl zwischen Pixel, Vektor und Isometrie ab.

**3D (Wunsch des Nutzers, 18.12.2026):** Umstellung auf Low-Poly-3D mit Three.js und freien CC0-Modellen. Plan, offene Fragen und Stand der Modellbeschaffung in `Plan-3D.md`. Wartet auf Freigabe; die Modelle lädt der Nutzer selbst hoch.

## Schwierigkeit im Spielverlauf (Idee des Nutzers, nicht entschieden)

Am Anfang ist die Versorgung (v. a. Schnaps) hinderlich, später läuft die Wirtschaft von selbst und Geld wird zu leicht.
Mögliche Wege: Verbrauch oder Unterhalt steigen mit Einwohnerzahl oder Zeitalter; eine eigene Einstellung «wird mit der Zeit schwerer»;
Konkurrenten oder Ereignisse, die mit dem Wachstum zunehmen. Entschieden 23.12.2026 (Nutzer): leichterer Anfang (weniger Schnaps bis 100 Einwohner), umgesetzt. Das «Geld wird später zu leicht» ist damit nicht gelöst.

## Konkurrenten

Nicht im Etappenplan. Grundlage vorhanden: Gebiete haben einen Besitzer (`owner`, z. B. Händlerinsel).

1. **Einfach (etwa eine Etappe, empfohlen):** Konkurrenten besiedeln mit der Zeit freie Inseln und wachsen nach festem Bauplan, ohne echte Rechnung. Sie handeln wie der Händler, mit Preisen je nach ihrem Vorrat. Gibt einen Wettlauf um die Inseln.
2. **Mittel:** Konkurrenten rechnen nach denselben Regeln wie der Spieler (Produktion, Bedürfnisse, Schiffe, Routen). Braucht eine Entscheidungslogik und viel Abstimmung.
3. **Schwer:** Diplomatie, Verträge, Inseln übernehmen. Gehört zum Krieg (Etappe 9).

Entschieden (18.12.2026): erst Piraten mit Kriegsschiffen (umgesetzt), danach als eigener Schritt ein Konkurrent mit Inseln.
Entschieden (22.12.2026, Nutzer): Stufe 2 «Mittel»; 2 Konkurrenten in der Heimat, 1 in der Karibik; Themeninseln erst spät (ab Früher Neuzeit des Spielers); Handel am Hafen, Ansehen, Meldungen. Schritt 1 umgesetzt (Details in CLAUDE.md).

Entschieden (22.12.2026, Nutzer): Ausbau in vier Teilen. (1) Konkurrenten erreichen alle Stufen (Heimat bis Ingenieure, Karibik bis Grundbesitzer). (2) Werft statt Schiffskauf: Schiffe mit Material und Bauzeit, Kriegsschiffe mit Kanonen, Kohle und Pulver aus eigenem Vorrat. (3) Wettbewerb: begrenzter Händlervorrat mit Nachschub und Preisen nach Vorrat (trifft auch den Spieler), Preisdruck durch Verkäufe, Wettlauf um Inseln mit seltenen Rohstoffen samt Meldung. (4) Verträge in drei Stufen: ohne Vertrag; Handelsvertrag ab Ansehen 60 (kostet Münzen, bessere Preise, Handel auch bei tiefem Ansehen); Bündnis ab 80 (ihre Kriegsschiffe schützen auch Spielerschiffe); unter 25 Feindschaft (kein Handel, sie besiedeln bevorzugt Inseln, die der Spieler kennt). Namen und Farben bleiben.

Nächste Schritte (nicht entschieden):
- ~~Sichtbare Schiffe der Konkurrenten~~ (umgesetzt 22.12.2026).
- Konkurrenten handeln mit dem Händler (z. B. Rum für Arbeiter in der Heimat), mit Routen.
- Ansehen in Verträge und Krieg überführen (Etappe 9).
- ~~Namen und Farben vom Nutzer bestätigen lassen~~ (22.12.2026: bleiben).

## Stadtentwicklung: Verkehr, Versorgungsnetze, Wohlbefinden (Wunsch des Nutzers, 18.12.2026, nur Planung)

Noch nicht programmieren. Erst gemeinsam besprechen. Die Grundlagen sollten aber früh mitgedacht werden, damit spätere Schritte ohne Umbau passen.

**Schienen und Züge (Transport auf der Insel)**
- Schienen sind ein eigener Verkehrsweg mit eigenen Kacheln, neben den Wegen der Handkarren. Züge fahren nur auf Schienen, nie auf Wegen (Klarstellung des Nutzers, 18.12.2026).
- Auf den Wegen liegt später das Stromnetz (Freileitungen über den Wegen), nicht die Schiene.
- Züge fahren zuerst mit Kohle, später mit Öl oder Strom. Antrieb und Treibstoff deshalb als Daten anlegen, wie `fuel` bei den Schiffen.
- Strecken lassen sich später elektrifizieren: Oberleitungen werden als Ausbaustufe auf bestehende Schienen gebaut (wie `levels` beim Lager).
- Entschieden (18.12.2026): Züge fahren nur zwischen Bahnhöfen (eigene Gebäude) und transportieren nur Brennstoffe: Kohle, später Öl. Sie bringen sie von der Förderstelle (Mine, Ölquelle) zum Kraftwerk oder zur Fabrik, viel mehr auf einmal als Karren (wie in Anno 1800). Sie kommen zu den Karren dazu und ersetzen sie nicht.
- Der gemeinsame Inselvorrat bleibt. Getrennte Vorräte je Lager würden Logistik und Bilanz grundlegend ändern; das wäre ein eigenes Grossprojekt.
- Später als Ausbau prüfen: Güterbahnhöfe, die wie Lager wirken und auch andere Waren schneller transportieren.
- Offen: Wie kommen Brennstoffe zum Bahnhof (Mine direkt am Bahnhof oder Karren)? Liefert der Zug in den Inselvorrat oder direkt ins Eingangslager von Kraftwerk und Fabrik? Feste Routen wie bei Schiffen? Kreuzungen von Weg und Schiene? Erst sinnvoll zusammen mit den Kraftwerken.

**Strom**
- Kraftwerke ab einem späteren Zeitalter oder einer späteren Stufe, ähnlich wie in Anno 1800.
- Ein Stromnetz zuerst mit Freileitungen. Diese lassen sich überall bauen, wo Wege sind (auf den Weg gelegt).
- Später unterirdische Kabel.
- Strom verbessert Betriebe und versorgt elektrische Züge.

**Wasser und Abwasser**
- Wasserversorgung über Brunnen, über Quellen im Gebirge und später über Entsalzungsanlagen an der Küste.
- Kanalisation (unterirdisch) mit Kläranlage.
- Die Netze (Wasser, Abwasser, Strom) sind eine eigene Ebene unter oder über den Wegen. Sie brauchen eine eigene Ansicht zum Bauen.

**Wohlbefinden und Einrichtungen**
- Gaststätte, Bordell, Zirkus, Kirche und Bibliothek. Sie wirken auf das Wohlbefinden, damit ein «Ökosystem» wie in einer echten Gesellschaft entsteht.
- Ergänzungen aus dem Gespräch (Vorschläge, nicht bestätigt): Marktplatz und Badehaus früh, später Schule, Theater, Park, Hospital und Friedhof. Sicherheit durch Wache und Gefängnis (eine Feuerwache gibt es schon).
- Hygiene als Zusammenhang: Ohne Wasser und Kanalisation drohen Seuchen. Das macht Brunnen und Kläranlage erst sinnvoll und passt zu den Ereignissen (data/events.json).
- Feste wie ein Markttag oder ein Zirkus heben das Wohlbefinden zeitweise.
- Vorschlag Bordell: wie eine Gaststätte, aber mit Nebenwirkungen (Krankheit, Unruhe), damit es ein Abwägen bleibt und nicht nur ein Vorteil ist.

**Plan: Einrichtungen je Stufe (vom Nutzer als Plan bestätigt, 18.12.2026; Spielaufbau, keine historische Angabe)**

| Stufe | Einrichtungen |
|---|---|
| Bauern | Kirche (umgesetzt), Marktplatz |
| Bürger | Gaststätte (umgesetzt), Badehaus, Friedhof |
| Arbeiter | Bordell (mit Nebenwirkung), Wache, Hospital |
| Handwerker | Schule, Bibliothek, Zirkus |
| Ingenieure | Theater, Park, Gefängnis |

Marktplatz mit Ausbaustufen (Wunsch Nutzer, 18.12.2026): Der Marktplatz wächst in späteren Zeitaltern zum grossen Warenhaus und später zum Supermarkt. Umsetzung wie die Ausbaustufen des Lagers (`levels` in data/buildings.json): jede Stufe mit eigenem Namen, Aussehen, grösserer Reichweite und mehr Wohlbefinden, bezahlt per Ausbau. Offen: welche Stufe in welchem Zeitalter, ob der Ausbau an das Zeitalter gebunden ist und ob auch andere Einrichtungen so mitwachsen (z. B. Badehaus → Hallenbad).
Freischaltung: entschieden 23.12.2026 mit der jeweiligen Stufe (wie beim Fähranleger); einige brauchen Waren. Schritt 1 (Marktplatz, Badehaus, Friedhof) und Schritt 2 (Bordell, Bibliothek, Zirkus, Theater, Park, Gefängnis) umgesetzt. Die Einrichtungen sind keine Pflicht für den Aufstieg, sie heben nur das Wohlbefinden. Werte, Waren und Reichweiten noch offen.

**Tourismus und öffentlicher Verkehr (Wunsch Nutzer, 18.12.2026, Planung)**
- Tourismus: Attraktionen locken Gäste an, die Geld bringen. Die Einrichtungen für das Wohlbefinden zählen dazu (Pluspunkte). Zusätzlich ein Zoo: Touristenattraktion und hebt das Wohlbefinden der Einwohner. In der Schweiz die Skigebiete (siehe Etappe 7, Punkt 7).
- ÖV auf Schienen: Personenzüge auf denselben Schienen wie die Brennstoffzüge, zwischen Bahnhöfen.
- ÖV erweitert die Reichweite der Einrichtungen. Die Entfernung zählt so: Fussweg bis zum Bahnhof + Bahnstrecke × 0,1 + Fussweg vom Bahnhof zum Gebäude. Ein Zoo mit Bahnanschluss wirkt so auch in einem anderen Stadtteil.
- Busse: Bushaltestellen und ein zentraler Busbahnhof, von dem die Busse losfahren. Busse fahren auf den Strassen (Wegen) entlang einer Buslinie. Busstrecke zählt ein Drittel des Fusswegs (Faktor 1/3).
- Entschieden (18.12.2026): Der Fussweg wird über Wege gemessen, nicht als Luftlinie, damit sich ein durchdachtes Wegenetz lohnt. Bahn und Bus verkürzen die Entfernung für alle Einrichtungen mit Reichweite (Kirche, Gaststätte, Zoo usw.), für Anwohner und Touristen gleich. Eine Buslinie steigert so schon die Wirkung einzelner Gebäude.
- Technisch: Die Reichweite wird dann nicht mehr als Kreis gemessen, sondern als kürzester Weg über Fusswege, Bus und Bahn (Wegsuche mit Kosten je Strecke: Weg 1, Bus 1/3, Bahn 1/10). Das ist rechenaufwendiger; nur neu berechnen, wenn sich Gebäude oder Netze ändern.
- Entschieden (18.12.2026): Störungen durch Industrie wirken weiter als Kreis durch die Luft, nicht über Wege.
- Eine gute ÖV-Anbindung (Bushaltestelle oder Bahnhof in der Nähe) hebt das Wohlbefinden schon für sich ein wenig (kleiner Wert, z. B. +1).
- Offen: Wie zählt der Weg von der Haustür zum nächsten Weg (Häuser stehen am Weg)? Fahren Personen- und Brennstoffzüge auf derselben Strecke (dann sind Kreuzungen und Wartezeiten nötig)? Brauchen Touristen Waren (wie die Bedürfnisse der Bewohner) oder nur Attraktionen? Kommen die Touristen mit Schiffen (sichtbar) oder einfach als Zahl am Tourismushafen?
- Touristen (Wunsch Nutzer, 18.12.2026):
  - Brauchen einen eigenen Tourismushafen oder eine Tourismus-Anlegestelle, sonst kommen keine.
  - Grundkontingent: Ein Teil der Touristen wohnt bei den normalen Bewohnern, etwa 5 % der Einwohnerzahl (Platzhalter; z. B. 1500 Einwohner → 75 Touristen). Die Begründung muss das Spiel nicht zeigen.
  - Mehr Touristen nur mit Hotels. Die Auslastung eines Hotels hängt davon ab, wie nah es an den Attraktionen liegt, gemessen über Wege, Bus und Bahn (keine Luftlinie).
  - Touristen werden wie Bewohner behandelt: Für sie gelten dieselben Reichweiten zu Attraktionen und Einrichtungen.
  - Geld: pauschal je Tourist (z. B. N Münzen pro Tourist und Minute, Wert noch offen), nicht je Besuch.
- Hinweis: Der Entscheid «Züge nur für Brennstoffe» gilt für den Güterverkehr. Personenzüge für den ÖV kommen als eigene Zugart dazu.

**Später: Flughäfen (Wunsch Nutzer, 18.12.2026, Ideenspeicher)**
- Flughäfen in einem späten Zeitalter, verbunden mit Bürokomplexen und einem «höheren Wirtschaftsbereich» (Dienstleistungen).
- Bringen Touristen (mit einpreisen) und können Fracht verschicken.
- Noch nicht planen; erst nach ÖV und Tourismus.

**Polizei und Sicherheit (Wunsch Nutzer, 18.12.2026, Planung)**
- Polizei (Wache) wirkt positiv auf das Wohlbefinden in ihrer Reichweite (Sicherheitsempfinden).
- Fehlt Polizei, kommt es zu Ausschreitungen und Randale: ein neues Ereignis, das ähnlich wie der Brand wirkt (Gebäude beschädigt oder stillgelegt). Eine Wache in Reichweite verhindert oder beendet es, so wie die Feuerwache beim Brand.
- Entschieden und umgesetzt 23.12.2026: Randale legt Betriebe still und Häuser zahlen keine Steuern, nichts wird zerstört; Ursache schlechtes Wohlbefinden; erst mit der Polizeiwache (Details in CLAUDE.md).

**Gesundheit (Wunsch Nutzer, 18.12.2026, Planung)**
- Wie bei der Polizei: Krankenhäuser, dazu kleinere Einrichtungen wie Arztpraxis oder Physiotherapie, heben das Wohlbefinden in ihrer Reichweite.
- Fehlen sie, kommt es zu Krankheiten oder Seuchen: ein Ereignis wie Brand oder Randale. Ein Krankenhaus oder eine Praxis in Reichweite verhindert oder beendet es. Passt zur Hygiene (Wasser, Kanalisation).
- Bäder (Badehaus, später Hallenbad) zählen ebenfalls zur Gesundheit: Sie heben das Wohlbefinden und sorgen für Hygiene.
- Hygienische Missstände (keine Bäder, kein Wasser, keine Kanalisation) lösen Krankheiten aus, die sich ausbreiten: Wie der Brand springt die Krankheit von Haus zu Haus über, bis sie eingedämmt wird (Krankenhaus, Praxis in Reichweite; vielleicht auch Bäder als Vorbeugung).
- Entschieden und umgesetzt 23.12.2026: Seuche – Kranke arbeiten nicht, halbe Steuern, beim Ausbruch sterben 15 %; Arztpraxis und Krankenhaus dämmen ein, ein Badehaus senkt das Risiko (Details in CLAUDE.md). Wasser und Kanalisation fehlen noch.

**Radius mit positiver und negativer Wirkung**
- Jede Einrichtung wirkt in einem Radius (wie `defenseRadius` bei Feuerwache und Jäger). Dadurch zählt die Stadtplanung.
- Industrie wirkt in ihrem Radius negativ auf Wohnhäuser (Lärm, Rauch, Gestank).
- Klarstellung Nutzer (18.12.2026): Auch Tierhaltung stört: Schweinezucht und Schaffarm, Stärke wie bei der Industrie je Zeitalter. Ackerbau und übrige Landwirtschaft stören nicht. Eingebaut (18.12.2026) als leichte Störung wie Werkstoffe und Minen. Die Alp in der Schweiz stört nicht (Entscheid Nutzer, 18.12.2026).
- Ebenfalls störend (Entscheid Nutzer, 18.12.2026): Kläranlage, Mülldeponie und ähnliche Entsorgungsanlagen. Wohnhäuser sollte man nicht daneben bauen.
- Die Stärke hängt vom Zeitalter ab. Früher stört ein Schwerindustriebetrieb die Leute wenig, in späteren Zeitaltern immer mehr. Dafür eine Wirkung je Zeitalter in den Daten, z. B. `nuisance: { radius, byEra: { … } }`.
- Folgen von schlechtem Wohlbefinden: siehe Entscheid unten.

**Entschieden (18.12.2026):** Wohlbefinden ist ein eigener Wert je Wohnhaus, wie bei Anno 1800. Es wird nicht als zusätzliches Bedürfnis je Stufe gezählt. Der Wert entsteht aus den Einrichtungen in Reichweite (positiv) und der Industrie in Reichweite (negativ, je Zeitalter).
Folgen: Ein schlechter Wert senkt die Steuern des Hauses. Ist der Wert sehr schlecht, ziehen Bewohner aus. Ein guter Wert gibt einen Steuerbonus über den Normalwert.

**Umgesetzt (18.12.2026, Schritt 1):** Wohlbefinden je Haus mit Steuerbonus/-abzug und Auszug, Kirche und Gaststätte, Störung durch Werkstoffe, Minen, Industrie und Fabriken je Zeitalter (Details in CLAUDE.md). Weitere Einrichtungen (Zirkus, Bibliothek, Bordell, Schule …) und die Netze folgen später.

**Offene Fragen**
- Schwellen und Stärke der Folgen (wie viel weniger Steuern, ab welchem Wert ziehen Leute aus, wie viele).
- Zeitalter nach der Industrialisierung: Die Zeitalter nach der Industrialisierung sind im Konzept noch nicht festgelegt (Spielkonzept Abschnitt 11 und 13).
- Wo im Etappenplan? Vermutlich nach Etappe 7, mit den späteren Zeitaltern.
- Historische Zuordnung (wann gab es Kanalisation, Elektrifizierung, Kläranlagen) nicht aus dem Gedächtnis festlegen, sondern Quellen des Nutzers abwarten.

## Etappe 7: Weitere Regionen (nächste Etappe laut Plan)

Beispiele aus dem Konzept: Karibik (Rum, Baumwolle, Gold, Piraten), Polarregion (Eis, Pelze), weitere möglich.

Nötig wären in jedem Fall:
- eine zweite Regionsdatei,
- eine eigene Karte je Region mit Umschalten,
- eine Verbindung zwischen den Regionen (Schiff fährt eine Weile),
- Waren, die nur dort wachsen, mit Bedarf in der Heimat,
- eine Forschung, die die Fahrt freischaltet.

### Etappe 7: Karibik als zweite Seekarte (Auftrag des Nutzers, 18.12.2026, Planung)

Wunsch: Rum, Baumwolle, Zigarren, Tomaten, Bananen, viele Piraten, später Konkurrenten.
**Entschieden (18.12.2026):** eigene Seekarte (wie Anno, eigenes Meer mit Inseln, Nebel und Piraten); eigene Bewohnerstufen vor Ort, ein Teil der Waren geht als Luxus in die Heimat; erst Karibik, danach Konkurrent; Fahrt ab der Frühen Neuzeit per Forschung.

**Schritte (Vorschlag)**
1. Technik + Seefahrt: data/regions/caribbean.json als zweite Seekarte in `world.maps` (rechts neben der Schweiz). Schiffe reisen über den Kartenrand hin (Weltkarte, Reisezeit) und tauchen am Rand der Karibik auf, wo sie selbst fahren, erkunden, besiedeln (Hafen aus der Ladung). Nebel, Wegsuche und Piraten je Seekarte. Ein Händler in der Karibik. Mehr Piraten dort (Faktor je Karte). Spielbar: hinfahren, erkunden, Insel besiedeln, handeln.
2. Wirtschaft: Karibik-Stufen und Ketten. Vorschlag (Namen und Mengen Platzhalter): Stufe K1 «Tagelöhner» (Bananen, Fisch), Stufe K2 «Pflanzer» (dazu Tomaten, Rum). Ketten: Zuckerrohrfeld → Rumbrennerei (Rum); Tabakfeld → Zigarrenmanufaktur (Zigarren); Baumwollfeld (Baumwolle); Tomatenfeld; Bananenplantage. Heimat: Rum für Arbeiter, Zigarren für Handwerker (beides entschieden), Baumwolle als Rohstoff (z. B. Weberei).
3. Konkurrent mit Inseln (siehe «Konkurrenten»), auf beiden Seekarten.

**Schritt 1 umgesetzt (18.12.2026):** Seekarte, Reise (120 s), Forschung «Fahrt in die Karibik», 5 Inseln + Freihafen (Händler), Piratenfaktor 2, Grundgebäude. Inselnamen, Grösse, Preise und Werte sind Platzhalter.

**Entschieden (18.12.2026, Nutzer):** Stufen K1 «Tagelöhner», K2 «Pflanzer» (Namen bestätigt). Rum ist ein Bedürfnis der Heimatstufe Arbeiter. Weitere Karibik-Stufen über K2 hinaus einplanen (19.12.2026 entschieden: K3 «Kaufleute», K4 «Grundbesitzer», siehe CLAUDE.md).

**Rohstoffe, die nur in der Karibik vorkommen (entschieden 18.12.2026: alle aufnehmen; Mengen, Zuordnung zu Stufen und Werte offen):**
- Felder auf fruchtbarem Boden (wie Acker, aber eigenes Vorkommen): Zuckerrohr, Tabak, Baumwolle, Kakao, Kaffee.
- Perlenbänke im Meer (wie Fischgrund): Perlentaucher → Perlen; mit Goldbarren → Schmuck (Luxus für Ingenieure).
- Edelholz (Mahagoni) in eigenen Wäldern: Edelholzfäller → Möbel (Luxus Heimat).
- Schwefel an der Vulkaninsel: Schwefelgrube → mit Kohle Schwarzpulver → Bedarf der Kanonengiesserei bzw. des Kriegsschiffs.
- Gold liegt schon auf der Vulkaninsel.

Zigarren sind ein Bedürfnis der Heimatstufe Handwerker (entschieden 18.12.2026).

**Schritt 2 umgesetzt (18.12.2026):** Stufen Tagelöhner und Pflanzer, Hütte, alle Karibik-Vorkommen mit Betrieben, Rum- und Zigarrenkette, Baumwollweberei in der Heimat. Mengen, Preise, Zeiten sind Platzhalter.

**Entschieden:** Schmuck für Ingenieure; Möbel (Heimat) und Kaffee (Heimat) für Handwerker und Ingenieure; Schwarzpulver für die Kanonengiesserei; Kakao später für Schokolade.

**Offen:** Grösse der Karte und Zahl der Inseln; Reisezeit; ~~ob Gold aus dem Konzept auch dorthin gehört~~ (entschieden 20.12.2026: ja, Vulkaninsel). Historisches nicht aus dem Gedächtnis.

### Etappe 7: Schweiz als zweite Karte (Auftrag des Nutzers, Planung)

Seekarte bleibt Hauptkarte (fiktives Meer). Die Schweiz ist eine zweite Karte mit Landlogik: Täler wie Inseln,
Pässe als Handelsrouten (Gotthard, Simplon, Bernina). Schiffe sind das Scharnier. Regionen als Daten.

**Entschieden (siehe CLAUDE.md):** echte zweite Karte; Uhrenwerkstatt wandert in die Westschweiz
(Ware «Taschenuhren» bleibt, Rezept Metall → Zahnräder → Uhr); dieselbe Warenliste überall, getrennte Vorräte je Gebiet.

**Vier Tore auf der Seekarte** (Märkte, nicht spielbar; Startwaren je Tor):
- Rhein (Deutschland): Wein, Bier, Getreide, Eisenwaren, süddeutsches Salz
- Rhone (Frankreich): Salz, Wein, französische Waren
- Süden, Ticino/Po (Italien): Wein, Olivenöl, Reis, italienische Waren. Im Spiel einfach «Zugang von Süden».
- Inn/Donau (Österreich): Salz, Vieh, Holz
Das erste angelaufene Tor deckt «seinen» Landesteil auf. Die Schweiz wird erkundet, nicht erobert.

**Landesteile und Spezialitäten** (Vorgabe des Nutzers, aus dem Gedächtnis, vor festem Einbau prüfen):
- Tessin: Merlot, Kastanien, Mais/Polenta, Granit, Salami
- Westschweiz: Wein, Uhren, Schokolade, Greyerzer
- Graubünden: Bündnerfleisch, Roggen, Alpkäse, Holz, Wasserkraft
- Deutschschweiz: Emmentaler, Getreide, Obst/Most, Textilien, später Maschinen
Lange Ketten: Schokolade (Milch + importierter Kakao), Uhren (Metall → Zahnräder → Uhr). Luxusgüter für die Seekarte.

**Anschluss an den Bestand:**
- Gebiet = Tal, eigener Vorrat und Seed; Hafen ist nur das Datenmerkmal `harbor` → Handelsposten für Täler ohne Umbau.
- Transportmittel haben `kind`; Säumer als neue Art. Routen (Halte, Anweisungen, Mindestbestand) beziehen sich auf Gebiete und lassen sich für Säumer nutzen.
- Tore = Händler-Einträge mit eigenen Preisen. Granit kann die bisher unbenutzte Ware «Stein» füllen.
- Freischaltung per Forschung (Konzept Abschnitt 9), Schweizer Gebäude per Forschung und Zeitalter wie bisher.
- Scharnier: Ein Tor erscheint auf beiden Karten und teilt seinen Vorrat. Schiffe entladen auf der Seeseite, Säumer holen auf der Schweizer Seite ab. Die Flussfahrt wird nicht dargestellt.

**Vorschläge (noch nicht umgesetzt):**
- Spielmodus nennt eine Liste von Regionen statt genau einer (`data.region`).
- Befahrbares Gelände je Transportart aus dem Code (`PASSABLE_TERRAIN` in src/core/transport.js) in die Daten verschieben.
- Geländeerzeugung: Variante «Land mit Bergrand, Seen statt Meer» für Täler; Inseln bleiben unverändert.
- Eigene Bauleisten-Kategorien für die Schweiz; Bauleiste zeigt nur Gebäude der angezeigten Karte.

**Schritte (jeder spielbar):**
1. Zweite Karte + Rheintor (Markt Deutschland) + Deutschschweiz mit Handelsposten + Kette Kühe → Milch → Käse, Forschung «Fahrt in die Schweiz», Taste zum Umschalten.
2. Säumer und erster Pass, zweiter Landesteil.
3. Alle vier Tore und Landesteile.
4. Schokolade und Uhren (Verlegung der Uhrenwerkstatt).
5. Abnehmer der Luxusgüter auf der Seekarte.
6. Später: Sprachregionen, Passausbau, Winter, Wasserkraft, Sonderereignisse, spielbare Nachbarländer.
7. Skigebiete (Wunsch Nutzer, 18.12.2026): Einrichtung für das Wohlbefinden in der Schweiz. Im Winter zum Skifahren, im Sommer zum Wandern. Offen: Das Spiel kennt noch keine Jahreszeiten (siehe «Winter» in Punkt 6). Ohne sie wäre das Skigebiet eine Einrichtung mit gleicher Wirkung das ganze Jahr. Wirkt es auf die Bewohner der Täler oder lockt es Gäste an, die Geld bringen (Tourismus)? Ab welchem Zeitalter: nicht aus dem Gedächtnis festlegen.

**Noch offen** (vor Schritt 1 klären; der Nutzer will das später tun):
- Wer verbraucht Schokolade, Käse, Wein auf der Seekarte (Ingenieure, Stufe 6, nur Verkauf)?
- Ein Wein oder Merlot extra? (Käse: mehrere Sorten, entschieden) Was sind «französische» und «italienische Waren»?
- Welche Landesteile verbinden die drei Pässe? Ab welchem Zeitalter passen Schokolade, Uhren, Maschinen? (Recherche mit Quellen)
- Wasserkraft (neue Mechanik) auf später?

### To-do: Schweizer Karte verbessern (Vorschläge nach Schritt 1)

Ausgangslage: Die Karte ist ein zufälliges Tal in einer grauen Fläche und sieht nicht nach der Schweiz aus (siehe «Bekannte Schwächen → Schweiz»). Empfohlene Reihenfolge: erst 3, dann 2; 1 nur mit Vorlage.

3. ~~**Kleine Verbesserungen (schnell):**~~ (erledigt) Handelsposten weiter ins Tal setzen statt an den Rand; Gebirge ausserhalb der Täler mit Gipfeln zeichnen statt grauer Fläche; die Karte enger um das Tal legen.
2. **Anordnung der Landesteile (mittel):** Die Täler als eigene Gebiete grob an der richtigen Stelle: Deutschschweiz im Norden, Westschweiz im Westen, Tessin im Süden, Graubünden im Osten; dazwischen Gebirge, Verbindung über Pässe. Passt zur bestehenden Technik (Gebiete mit `map: swiss`).
1. **Von Hand gezeichnete Grundkarte (aufwendig):** Landesteile, Alpenkette, Flüsse (Rhein, Rhone, Ticino, Inn) und Pässe als grobes Raster in einer Datei; das Gelände wird darauf im Detail erzeugt. Umrisse und Flussläufe nicht aus dem Gedächtnis: braucht eine Vorlage des Nutzers oder eine gemeinsam geprüfte Quelle.

### Weitere offene Punkte für andere Regionen
- Welche Waren und Ketten (Produktionsketten-PDF des Nutzers)?
- ~~Piraten jetzt oder erst mit dem Krieg (Etappe 9)?~~ (entschieden: jetzt, mit Kriegsschiffen)

## To-do (Wunsch Nutzer 23.12.2026, im Hintergrund weiterverfolgen)

**Einrichtungen und Aufstieg:** umgesetzt 23.12.2026 (Variante «eine je Insel»: für den Aufstieg reicht eine arbeitende Einrichtung auf der Insel, Reichweite zählt für die Bewohnerzahl; Arztpraxis und Schule Reichweite 16). Offen: ob die Reichweite zusätzlich das Wohlbefinden heben soll.

**Konkurrenten stärker machen (wichtig für einen späteren Krieg):**
1. ~~Die Regel oben~~ (umgesetzt) hilft direkt: Die Konkurrenten scheitern heute an Arztpraxis und Schule in Reichweite (20–30 Bürgerhäuser ohne) und an Ziegeln.
2. ~~Startbonus je Schwierigkeit~~ (umgesetzt 25.12.2026, `rivals` in data/difficulties.json; Konkurrenten übernehmen nicht mehr Steuer- und Unterhaltsfaktor des Spielers). Werte Platzhalter, nicht gemessen ausser «Mittel» (unverändert).
3. Geplantes Stadtraster: Häuser kompakt um Einrichtungen herum bauen statt über die ganze Insel verteilen. Getestet 29.12.2026 und verworfen (12 Spiele × 150 min, Vergleich 67 375 Einwohner aller Konkurrenten): Abzug in der Platzwahl für jedes Haus ausserhalb der Reichweite einer bestehenden Einrichtungsart; Gewicht 20: −5 % (Brandt −21 %); Gewicht 6: +4,8 %, aber nur in 5 von 12 Spielen besser (zwei Ausreisser +42 % und +52 %). Nicht übernommen.
4. Erst wenn nötig: günstigere Kosten für die KI auf höheren Schwierigkeiten (in vielen Aufbauspielen üblich, aber unschön).
Reihenfolge-Vorschlag: zuerst 1, dann 2 und 3.
Messläufe 23.12.2026 (6 Seeds × 150 min):
- Nach Punkt 1 kaum Wirkung. Hauptursache war die neue Seuche: Sie sprang ohne Grenze, über 40 Ausbrüche liefen gleichzeitig, Steuern brachen ein, Konkurrenten gingen pleite (bis −19 000 Münzen). Behoben (je Ausbruch ein Sprung, danach 10 min Schutz): Einwohner der Heimat-Konkurrenten 6139 → 9909.
- Weiter offen: Bauernhäuser oft nicht voll versorgt (Fisch, Schnaps); Ziegelmangel; viele Inseln ohne arbeitende Schule oder Arztpraxis (meist fehlt Geld); Arbeiterhäuser bleiben selten (2 in 12 Läufen).
- Ein Konkurrent hob zu viele Häuser auf Arbeiter (320 Bauern fehlten, 187 Arbeiter ohne Arbeit). Rückbau über mehrere Stufen getestet und verworfen: half dort (+300 Einwohner), die Karibik-Konkurrenz verlor 11 % (Rückbau und Wiederaufstieg im Wechsel). Besser wäre, gar nicht erst zu weit aufzusteigen.
- Wunsch Nutzer 23.12.2026 umgesetzt: Fischer, Kartoffelfeld und Brennerei 20 % schneller, Lager je ein Karren mehr. Messlauf: Heimat-Konkurrenten 9909 → 15 212 Einwohner, Casa Morena 11 769 → 14 526, Industrialisierung in 10 von 12 Läufen (vorher 8), Arbeiterhäuser 7 statt 2.
- Aufstiegsbremse getestet und verworfen (kein Aufstieg, solange eine untere Stufe knapp ist oder die Zielstufe mehr als 40 Leute ohne Arbeit hat): mit den schnelleren Betrieben 7392 statt 15 212 Einwohner in der Heimat, Karibik −44 %. Häuser höherer Stufe fassen mehr Leute; der Verlust wiegt schwerer als der Bauernmangel.
- Messlauf 23.12.2026 (6 Spiele × 150 min, Einwohner aller Konkurrenten, vorher 29 738): A reiche Konkurrenten fahren doppelt so oft zum Händler und kaufen mehr −2 %; C früherer Hausrückbau (8/20 statt 15/40) −10 %; D bis 6 Bauten ab 2000 Münzen −1 %; E Besiedlung ab 600 s alle 400 s (statt 900/600) +3 %, übernommen. Fehler gefunden und behoben: Lagen die Rasterlinien links und oben am Hafen im Meer, kam kein Weg vom Hafen weg (Brandt blieb in einem Spiel bei 510 Einwohnern, jetzt 1587); Korrektur + E zusammen +6,6 %. Ein gespeicherter Konkurrent, dessen Startinsel schon so blockiert ist, bleibt blockiert.
- Messlauf 24.12.2026, Idee H verworfen: Bei hungernden Bewohnern (mittlere Versorgung des knappsten Bedürfnisses unter einer Schwelle) Papiermühle und Schreibstube nicht mehr schützen. Schwelle 0,5: Heimat-Konkurrenten +3,4 %; 0,3: −11 %; 0,7: −19 %. Nicht stetig, also Zufall. Anlass: Albrecht gerät in Spiel a in einen Hunger-Kreislauf (zu wenig Fisch → Bewohner ziehen aus → Arbeitskräfte fehlen → kein neuer Fischer; nach 36 min 12 Häuser mit meist 2 Bewohnern). Offen.
- Messlauf 25.12.2026: Casa Morena hatte nach 120 min über 50 000 Münzen, aber nur 4 Inseln: Besiedelt wurde nur von der Hauptinsel aus, und dort fehlte Holz (Insel voll). Jetzt fährt er von der ersten eigenen Insel mit Material los: Casa Morena +7,9 % (5 von 6 Spielen besser), Heimat fast gleich. Übernommen.
- Messlauf 25.12.2026, Idee W nicht übernommen: Viele Inseln der Konkurrenten stehen bei 0 Holz und können nichts bauen, weil die KI Holzfäller nur nachbaut, wenn die Bilanz (Herstellung − Verbrauch) knapp ist; Baukosten zählen dort nicht. W = bei Vorrat unter 3 trotzdem nachbauen. Mit allen Baumaterialien: Casa Morena +8,6 %, Brandt −15 %; nur Rohstoffbetriebe: gesamt ±0 %. Nicht eindeutig. Besser wäre wohl, Baukosten der geplanten Bauten in die Bilanz aufzunehmen (offen).
- Messlauf 25.12.2026 mit 12 Spielen (Vergleich: Stand mit Besiedlung von jeder Insel; Heimat 29 417, Casa Morena 27 908 Einwohner nach 150 min):
  - Idee B, Baukosten als Verbrauch in der Bilanz (Mittel über 10 min): Brandt −16 % (in 9 von 12 Spielen schlechter), Albrecht +5 %, Casa Morena +13 %, aber nur wegen eines Spiels. Nicht übernommen.
  - Idee F, vorsorgliche Feuerwache ab 6 brennbaren Gebäuden statt ab 6 Häusern: Heimat −2 %, Casa Morena −2 %. F2, dasselbe mit hoher Priorität: Casa Morena stirbt in 3 von 12 Spielen. Beide nicht übernommen.
- ~~Bekannte Schwäche~~ (behoben 25.12.2026, Entscheid Nutzer: kein Brand in den ersten 15 Minuten, `notBefore`) (gefunden 25.12.2026): Ein früher Brand kann eine junge Siedlung ganz vernichten. Er springt alle 15 s über, und ohne Feuerwache bleibt nichts stehen. Casa Morena verlor in einem Spiel nach 6 Minuten alle Gebäude, hatte danach 130 Münzen und erholte sich nie mehr (10 Einwohner nach 150 min). Das trifft auch den Spieler. Mögliche Abhilfe (Entscheid Nutzer): kein Brand in den ersten Minuten, Brand springt erst nach längerer Zeit über oder höchstens auf wenige Gebäude, oder die Konkurrenz bekommt nach einem Totalverlust Hilfe.
- Messlauf 25.12.2026 nach der Brand-Schonfrist (12 Spiele, 150 min): alle Konkurrenten 57 325 → 61 123 Einwohner (+6,6 %); Brandt +12 %, Albrecht +2 %, Casa Morena +6 %. Casa Morena überlebt jetzt auch Spiel h (10 → 1852 Einwohner).
- Bekannte Schwäche Messverfahren: Kleine Änderungen an der KI verschieben einzelne Spiele um ±20 bis 70 % (die Abläufe sind chaotisch). Mit 6 Spielen sind Unterschiede unter etwa 5 % nicht sicher. Für feinere Entscheide mehr Spiele messen (dauert länger).
- Getestet und zurückgenommen (Wunsch Nutzer 23.12.2026): Tomatenfeld, Zuckerrohrfeld, Rumbrennerei mit Pflanzern. Messlauf: Pflanzer haben jetzt Arbeit (z. B. 376 Pflanzer, Bedarf 182 statt 0), aber Casa Morena wächst langsamer: 9991 statt 14 526 Einwohner (−31 %), nach 90 min eine Insel statt drei und kaum Geld (297 statt 4565 Münzen). Vermutung: Vorher brachten Zuckerrohr und Rum mit Tagelöhnern früh Geld; jetzt fehlt bis zu den ersten Pflanzern diese Einnahme, Schule und Papiermühle bleiben aus Geldmangel liegen. Nicht weiter untersucht.
- Casa Morena hat viele Pflanzer und Kaufleute ohne Arbeitsplätze (z. B. 300 Pflanzer, Bedarf 0); Bananen fehlen. Messlauf 29.12.2026 (Seed a, 150 min): 612 Pflanzer und 440 Kaufleute ohne Arbeit, Tagelöhner fehlen (304/340); Bananen-, Tomaten- und Zuckerrohrbetriebe scheitern deshalb an «workers», Hütten-Baustellen warten auf Holz (Vorrat 0), auf vier von acht Inseln ist kein Platz für Holzfäller, der Freihafen hat nur rund 60 Holz (Nachschub etwa 6/min). Dabei 260 000 Münzen. Umgesetzt 29.12.2026 (Entscheid Nutzer): Höhere Stufen helfen aus. Messung 12 Spiele × 150 min: alle Konkurrenten +13 % Einwohner (67 375 → 76 287), besser in 8 von 12, Casa Morena +15 %. Wichtig: Die KI muss für Hausbau und Aufstieg die eigenen Leute der Stufe zählen (ohne Aushilfe), sonst baut sie zu wenig Häuser der untersten Stufe (ohne diese Anpassung −21 %). Offen bleibt der Holzmangel (Freihafen etwa 60 Holz, kein Platz für Holzfäller).

## Mehrspieler online (Idee des Nutzers, 28.12.2026, Planung)

Ziel: online gegen andere Personen spielen.

Entscheide Nutzer 29.12.2026: 2–4 Spieler; im Mehrspielermodus keine KI-Konkurrenten; gegeneinander; der Server läuft auf dem PC eines Spielers (Node); umgesetzt wird es zum Schluss, nach allen anderen Etappen. Folge: Über das Internet (nicht nur im selben Netz) braucht der Server-PC eine Portweiterleitung im Router oder einen Tunneldienst; welcher, ist offen. Die Konkurrenten-Logik (Handel, Ansehen, Verträge, Sichten) bleibt die Grundlage für menschliche Gegner.

Was schon passt:
- Spiellogik läuft ohne Grafik, auch in Node (Tests), könnte also unverändert auf einem Server laufen.
- Konkurrenten sind bereits gleichwertige Spieler in derselben Welt (eigene Kasse, Gebäude, Forschung, Inseln, Ereignisse; Sicht `Object.create(game)` mit `ownerId`). Ein Mensch wäre ein Konkurrent ohne KI.
- Handel am Hafen, Ansehen und Verträge (src/core/treaty.js) lassen sich zwischen Menschen wiederverwenden.
- Karte und Zufall kommen aus dem Seed; in src/core kein `Math.random` und keine Uhrzeit (geprüft 28.12.2026).

Was fehlt:
- Befehlsschicht: Die Oberfläche (src/main.js, rund 20 Stellen) ruft die Logik direkt auf. Neu: Befehle wie `{ player, kind: 'build', type, x, y }`, die an einer Stelle geprüft und ausgeführt werden.
- Mehrere menschliche Spieler im Spielstand: Der Spieler ist heute das Spielobjekt selbst (Kasse, Nebel, Forschung, Ansehen). Daraus würden gleichwertige Spieler.
- Server (Node, WebSocket) oder ein Gastgeber-Browser; Lobby, Beitreten, Verbindungsabbruch, Speichern.
- Zeit: Pause und 2×/4× gehen nicht für einen allein (festes Tempo oder Abstimmung).
- Die Claude-Seite ist statisch und kann keinen Spielserver betreiben; eigenes Hosting nötig, Kosten nicht bekannt.

Möglicher Stufenplan (je Stufe für sich nutzbar):
1. Befehlsschicht: alle Handlungen der Oberfläche als Befehle (src/core/commands.js), mit Tests. Nutzen auch ohne Mehrspieler (Wiederholung, Fehlersuche, Befehlsprotokoll).
2. Spieler als Sicht: der menschliche Spieler wird wie ein Konkurrent eine Sicht mit `ownerId`; mehrere menschliche Spieler im Spielstand; Spielstand-Version erhöhen.
3. Zwei Fenster auf einem Rechner: ein Fenster rechnet, das andere schickt Befehle (BroadcastChannel). Zum Testen ohne Server.
4. Server in Node mit WebSocket: rechnet die Welt, prüft Befehle (kein Schummeln), schickt den Stand; einfache Lobby mit Spielcode.
5. Feinschliff: Wiederverbinden, Speichern auf dem Server, Chat, Verträge und Handel zwischen Spielern, Tempo-Abstimmung.

Noch offen: Ansehen und Verträge zwischen Menschen (gleiche Regeln wie mit der KI?), Startinseln für 3–4 Spieler (heute nur Spieler + 2 Heimat-Konkurrenten mit festen Startinseln), Spieltempo, Verhalten bei Verbindungsabbruch, Siegbedingung.

Bedenken: Grosser Umbau über mehrere Etappen; die Simulation mit drei KI-Konkurrenten ist schon rechenintensiv (Messlauf: 150 Spielminuten in einigen Minuten Rechenzeit), mehrere Spieler und Inseln brauchen mehr. Ein gleichzeitiges Rechnen auf allen Rechnern (nur Befehle austauschen) wäre empfindlich: kleinste Abweichungen lassen die Spiele auseinanderlaufen.

## Probespielen und Abstimmung

Alle Mengen, Preise, Zeiten und Arbeitskräfte sind Platzhalter. Noch niemand hat bis zur Industrialisierung gespielt.
Ein Durchgang mit Notizen, wo es hakt oder zu lange dauert, wäre wertvoll.

## Krieg (Entscheide Nutzer 31.12.2026)

Spieler gegen Konkurrenten (nicht untereinander). Beginn: Erklärung des Spielers oder des Konkurrenten bei anhaltender Feindschaft; Frieden kostet Münzen. Angreifbar: Schiffe und Inseln (Eroberung). Mit Landtruppen.

- Schritt 1 (umgesetzt 31.12.2026): Kriegszustand, Erklärung, Frieden, Waffenruhe, Seekrieg zwischen Schiffen und Küstengeschützen, Meldungen, Fenster «Konkurrenten».
- Schritt 2 (umgesetzt 31.12.2026): Kriegsschiffe beschiessen Gebäude in Schussweite (Geschütze, dann Hafen); bei 0 Lebenspunkten beschädigt (steht still, nichts zerstört), Reparatur von selbst nach 30 s ohne Treffer; Konkurrenten überfallen Inseln des Spielers.
- Schritt 3 (umgesetzt 31.12.2026, Entscheide Nutzer 31.12.2026):
  - Soldaten: Kaserne (ab Frühe Neuzeit) bildet Trupps aus, mit Arbeitskräften der Bürger; je Trupp Münzen, Werkzeug und Schwarzpulver, dazu Unterhalt je Trupp.
  - Landung: Schiff mit Soldaten an die Küste einer feindlichen Insel, deren Hafen beschädigt ist; Kampf automatisch gegen die Verteidiger (Soldaten der Insel und die festen Hafenleute); wer übrig bleibt, gewinnt.
  - Eroberung: alles geht an den Sieger (Gebäude, Bewohner, Vorrat); Häuser behalten ihre Stufe, Betriebe ohne die Forschung des Siegers werden stillgelegt.
  - Beide Seiten erobern, auch Startinseln. Verliert der Spieler alle Inseln, ist das Spiel verloren.

## Bekannte Schwächen

- ~~Ruckeln (gemessen 31.12.2026, Spielstand nach 80 min mit 3 Konkurrenten, rund 1500 Gebäude): Fast die ganze Rechenzeit geht an die Konkurrenten; Planungsschritte von 25–200 ms gaben kurze Ruckler.~~ Behoben: Wegsuche schneller, keine Suche zwischen Karten, Simulation im Web Worker (längstes Bild bei 4× Tempo 8 ms statt 169 ms).
- Grosse Spielstände (Spielstand des Nutzers 1.1.2027: 9 Stunden, rund 11 000 Gebäude, 1000 Karren): Die Simulation brauchte 0,81 s Rechenzeit je Spielsekunde, einzelne Schritte bis 2 s; bei 2× und 4× kam sie nicht mehr nach («hängt»). Behoben: Ereignisse je Gebäude und Gebiet verzeichnet, Abwehrgebäude je Typ, Gebäude nach Kennung für Karren, Fähr-Inseln und Lagerkapazität einmal je Schritt, Geldrechnung der KI einmal je Insel: jetzt 0,26 s, Spielgeschehen unverändert (Vergleich 50 min). Offen: Bei 4× läuft so ein Spielstand nur mit etwa 3,7× (gemessen auf dem Testrechner, auf langsameren Rechnern weniger); ein Abbild für die Oberfläche kostet dort 35 ms Kopieren (davon etwa die Hälfte im Hauptthread).
- ~~Randale bei den Konkurrenten (1.1.2027, Spielstand des Nutzers): 155 bzw. 172 Randale liefen gleichzeitig, die KI baute keine Polizeiwache dagegen.~~ Behoben (Entscheid Nutzer: «KI baut Polizei»): Nach 10 Spielminuten 19 bzw. 48. Rest: höchstens `maxDefense` (3) Wachen je Art und Insel; auf grossen Inseln reicht das nicht überall. Randale springt weiterhin ohne Grenze über (auch beim Spieler).
- Konkurrent Brandt im Spielstand des Nutzers (1.1.2027) mit −236 000 Münzen: Einnahmen 1120/min, Ausgaben 1670/min; die Randale (keine Steuern) war ein grosser Teil davon. Ob er sich jetzt erholt, ist nicht gemessen. Mit Schulden baut die KI sonst nichts, was Münzen kostet.
- ~~Spiel lief mit grossem Spielstand nur mit etwa 0,7× (Video des Nutzers 1.1.2027, GitHub Pages)~~ (vom Nutzer bestätigt behoben, 1.1.2027): Die Schleife holte je Takt höchstens 0,25 s nach; dauerte ein Schritt mit Planung der Konkurrenten länger, ging die Zeit verloren. Behoben: Im Worker bis 1 s je Takt und bis 2 s Rückstand (src/sim/runner.js). Dazu geht die Belegung nicht mehr im Abbild mit (entsteht auf der Oberfläche aus den Gebäuden), Schiffswege und Anlegestellen werden gemerkt. Offen: Rechnet ein Rechner für eine Spielsekunde länger als eine Sekunde, läuft das Spiel weiter langsamer (auf dem Testrechner 0,25 s); ein Abbild kostet bei diesem Spielstand noch etwa 25 ms Kopieren.
- Simulation im Worker (31.12.2026): Befehle wirken erst mit dem nächsten Zustand; rechnet der Worker gerade einen langen Planungsschritt, erscheint ein gebautes Gebäude bis etwa 0,2 s später. Schiffe und Karren bewegen sich wie bisher nur bei jedem Schritt (4-mal je Sekunde bei 1×), ohne Zwischenbilder. Ohne Worker (Ausweichbetrieb) ruckelt es wie vorher. Auf claude.ai läuft der Worker (vom Nutzer bestätigt 31.12.2026: keine Meldung beim Start). Die Rechenzeit der Konkurrenten bleibt hoch; auf langsamen Rechnern kann die Spielzeit bei 4× hinterherhinken.
- Konkurrenten ohne Höchstzahl an Inseln (31.12.2026): nicht gemessen; mehr Inseln heisst mehr Rechenzeit je Schritt und eventuell viele halb leere Inseln (wie bei den Kolonien).
- Krieg Schritt 3 (31.12.2026): nicht im echten Spiel erprobt, Werte Platzhalter (Kosten, Unterhalt, Kampfstärke). Kaserne nur in der Heimat (Bürger gibt es in der Karibik nicht); in der Karibik können Soldaten nur per Schiff hingebracht werden. Soldaten sind eine Ware: sie belegen Lagerplatz, Karren und Routen behandeln sie wie andere Waren. Kein Rückzug: gelandete Soldaten kämpfen bis zum Ende, endet der Krieg vorher, gehen sie verloren. Die KI greift nur mit einem Schiff an und wägt die Verteidiger nicht ab; sie verteidigt eigene Inseln nur mit den Soldaten, die zufällig im Vorrat liegen (`keepHome` nur auf der ersten Insel). Erobert eine Seite eine Insel, behält sie Wohnhäuser der Stufen des Verlierers, auch Karibik-Stufen; die Bedürfnisse bleiben dieselben. Ausgeschiedene Konkurrenten erscheinen nirgends mehr (kein Hinweis im Fenster «Konkurrenten»). Verlorenes Spiel: nur Meldung und Pause, kein eigener Bildschirm.
- Krieg Schritt 2 (31.12.2026): nicht im echten Spiel erprobt, Werte Platzhalter. Die Hafenkanone (Reichweite 5) schiesst weiter als ein Kriegsschiff (4): Ein einzelnes Kriegsschiff verliert gegen einen Hafen mit Pulver; Konkurrenten greifen trotzdem einzeln an (keine Flotten, kein Abwägen der Stärke). Die Startinseln liegen oft weiter als `raidRange` (250) auseinander, dann kommt kein Überfall. Beschädigte Lager, Märkte und Einrichtungen wirken teils weiter (Lagerplatz, Karren, Wohlbefinden-Einrichtungen ohne Waren). Der Spieler kann ein Gebäude nicht gezielt anwählen (nur Schiff davor fahren). Die KI der Konkurrenten weiss nicht, dass ihre Gebäude beschädigt sind (plant weiter, als liefen sie).
- Krieg Schritt 1 (31.12.2026): Werte (Strafe, Dauer, Friedenspreis, Jagdweite) Platzhalter, nicht im Spiel erprobt. Konkurrenten bauen im Krieg Kriegsschiffe erst ab `warships.richAbove` Münzen und mit der Forschung; ohne Kriegsschiff wehren sie sich nur mit Hafenkanone und Küstengeschützen. Konkurrenten bieten nie selbst Frieden an. Ihre Handelsschiffe fahren im Krieg weiter wie bisher (kein Ausweichen, kein Geleit). Fahrten zwischen den Karten (Kolonien) sind unsichtbar und darum nicht angreifbar. Der Spieler kann ihre Inseln noch nicht angreifen (Schritt 2/3).
- Nach einem erfolgreichen Bau zeigt die Infozeile sofort «Platz ist belegt», weil die Maus auf dem neuen Gebäude steht (Vorschau des Werkzeugs). Wirkt wie ein Fehlschlag (gemeldet beim Wegbau im Gebirge, 31.12.2026; dort fehlten in Wahrheit Holz oder Münzen: Weg im Gebirge 5 Münzen + 1 Holz je Feld).
- Kolonien der Konkurrenten (30.12.2026, Messlauf 8 Seeds × 150 min, Karibik ab Minute 40 frei): Brandt und Albrecht zusammen +43 % Einwohner (26276 statt 18392), fast alles in den Kolonien; in der Heimat gleich viele (18549 statt 18392). Casa Morena −6 % (Wettbewerb um Inseln). Schwächen: Einzelne Kolonien bleiben ohne Einwohner (z. B. Seed d: Albrecht 1 Insel, 0 Einwohner). Rum und Zigarren kommen in der Heimat kaum an (Vorrat meist 0); ob der Versand die Heimat-Bedürfnisse wirklich deckt, ist nicht gemessen. Fahrten zwischen den Karten reisen unsichtbar (keine Schiffe am Kartenrand), Piraten können sie nicht abfangen.
- ~~Kriegsschiffe können eine Route nicht begleiten.~~ (behoben: Begleitschutz für ein Schiff, Patrouille)
- Begleitschutz sucht jede Sekunde einen neuen Weg zum begleiteten Schiff; bei vielen Begleitschiffen auf grossen Karten kann das bremsen.
- Mit gewähltem Kriegsschiff wird ein Rechtsklick nahe einem eigenen Schiff zum Begleitbefehl statt zum Fahrbefehl.
- Ein Pirat verfolgt ein entdecktes Schiff ohne Grenze über die ganze Seekarte, solange es nicht anlegt; ein schnelles Schiff kann ihn nur über einen Hafen, eine Anlegestelle oder Werft abschütteln. Beobachten, ob das zu hart ist.
- Piraten erscheinen, sobald die Kanonengiesserei freigeschaltet ist (Forschung «Bergbau»), unabhängig davon, ob schon ein Kriegsschiff da ist; Abstand und Erstverzögerung sind Platzhalter.
- ~~Rechtsklick aufs Meer nahe einer Insel liess das Schiff zum Hafen statt zum angeklickten Punkt fahren (Meerkacheln im Inselrechteck zählten als Insel; gemeldet vom Nutzer).~~ (behoben)
- Küstenschutz (26.12.2026): Schaden, Reichweite und Kosten von Hafenkanone, Küstenkanone und Geschützbatterie sind Platzhalter, nicht im Spiel gemessen. Hafen und Kanonen verbrauchen dasselbe Schwarzpulver wie das Nachladen der Kriegsschiffe; ohne Mindestbestand kann der Hafen das Pulver leer schiessen. ~~Konkurrenten setzen ihre Geschütze nur nahe den Hafen~~ (behoben: an Angriffsstellen); ~~Casa Morena baut keine~~ (behoben: Karibik-Kanone ab Pflanzern). Die stärkeren Werte (26.12.2026) sind gerechnet, nicht im Spiel erprobt: könnte jetzt zu stark sein (zwei Kanonen und Hafen versenken einen Piraten in etwa 6 s); Pulver holen sie nur beim Händler (keine eigene Pulvermühle dafür). Messlauf 26.12.2026 nach dem Ausbau (ein Seed, 150 min, Piraten ab Minute 5): Casa Morena 4 Geschütze, Kontor Albrecht 2, Brandt keines trotz 16 Angriffen und genug Geld: Ihm fehlen Kanonen. Seine Kanonengiesserei kommt nicht zustande (die Wünsche davor scheitern am Material), und Kanonen vom Händler kauft er kaum, weil alle vier Schiffe mit dem Warenausgleich beschäftigt sind (dann fährt keine Handelsfahrt). ~~Das ist eine allgemeine Schwäche der Konkurrenten-Schiffe, nicht nur der Geschütze.~~ (teilweise behoben 28.12.2026: Ist eine Handelsfahrt fällig, bleibt das letzte freie Schiff dafür frei, `tradeDue` in src/core/rivalAi.js. Messlauf g1, 150 min, Vergleich gleicher Stand ohne Änderung: Brandt 1 Geschütz statt 0, Albrecht 2 wie vorher, Casa Morena 2 statt 4 und 84 000 statt 226 000 Münzen; bis Minute 120 sind beide Läufe gleich. Nur ein Seed, die Abweichung bei Casa Morena ist nicht erklärt; Brandt wartet weiter lange auf Kanonen.) Pulver wird auch verbraucht, wenn ein Pirat nur vorbeifährt und kein Schiff jagt.
- Geschützbatterie im Meer (27.12.2026): Sie darf nur innerhalb des Inselrechtecks stehen; wo der Meeresrand der Insel schmal ist, geht das nicht ganz 4 Felder weit. Eine Batterie kann eine enge Durchfahrt versperren (nur Häfen, Anlegestellen und Werften sind geschützt). Schiffe, die schon unterwegs sind, und gemerkte Seewege der Konkurrenten fahren durch eine neu gebaute Batterie hindurch, bis sie neu planen. Nicht in einem langen Messlauf geprüft, wie oft die KI Batterien setzt.
- ~~Fenster am linken Rand (Waren, Forschung …) liefen über die Bauleiste; Handels-/Schiffsfenster verrutschte, sobald der Knopf «Verkaufen»/«−5» erschien (gemeldet vom Nutzer 27.12.2026).~~ (behoben: src/ui/layout.js misst den freien Platz, feste Spalten, Knöpfe immer sichtbar). Offen: Das Schiffsfenster am Händler ist danach nicht im Browser geprüft (die Testseite kommt ohne Spielstand nicht an einen Händler). Sind viele Fenster offen, werden sie schmaler (mindestens 200 Pixel) und scrollen; auf sehr kleinen Bildschirmen kann es eng bleiben.
- Grosse Karten (20.12.2026): Spielstände vor Version 16 lassen sich nicht mehr laden (Karte und Inseln haben sich verschoben); wer weiterspielen will, muss neu beginnen.
- Grosse Karten: Eine Schiffsfahrt quer über die Heimatkarte braucht bis etwa 100 ms Wegsuche (A*); bei vielen Schiffen auf Routen kann das Spiel kurz stocken. Abhilfe wäre eine gröbere Wegsuche auf dem Meer.
- Grosse Karten: Wege dauern doppelt so lang; Reisezeiten, Piratenabstände (`spawnDistance`, `hunt`) und Schiffstempo sind nicht angepasst. Nach dem Probespiel prüfen.
- Zufallsinseln: Vorkommen aus `extra` sind nicht garantiert (keine Mindestmenge); eine Insel kann ein genanntes Vorkommen kaum oder gar nicht haben.
- Zufallslage: Die Themeninseln (z. B. Erzinsel) können weit weg oder nah liegen; die Startfairness gilt nur auf der Startinsel selbst.
- Karibik: In der Kopfzeile (Vorrat) bleibt nach dem Kartenwechsel die zuletzt angezeigte Heimatinsel stehen, bis eine Insel der Karibik besiedelt ist; besiedeln geht nur über das Schiffsfenster («Hafen hier bauen»). (Die Bauleiste zeigt seit 18.12.2026 nur noch Gebäude der angezeigten Karte.)
- ~~Karibik: Es gibt dort noch keine Wohnhäuser und eigenen Waren (Schritt 2).~~ (behoben)
- Karibik: Selbstversorgung und «Zur Werft fahren» suchen nur auf der eigenen Seekarte; ohne Werft in der Karibik keine Reparatur dort.
- Karibik: Eine Route zwischen Heimat und Karibik reist bei jeder Fahrt 2 × 120 s; ob das zu lang ist, nach dem Probespiel prüfen.
- Rum und Zigarren als neue Bedürfnisse: Bestehende Arbeiter und Handwerker verlieren ohne Karibik einen Teil ihrer Bewohner bzw. Steuern. Als Überbrückung verkauft der Händler der Heimat Rum (45) und Zigarren (80) (vom Nutzer bestätigt, 18.12.2026).
- Karibik-Vorkommen: Inseln der Karibik werden mit den neuen Vorkommen anders erzeugt als in Schritt 1 (gleiches Gelände, andere Rohstoffe; bei geänderten Mindestmengen kann auch das Gelände anders ausfallen). Wer in der kurzen Zeit seit Schritt 1 schon eine Karibik-Insel besiedelt hat, kann Gebäude auf veränderten Kacheln haben. SAVE_VERSION nicht erhöht.
- ~~Kakao, Kaffee, Perlen, Edelholz, Schwefel sind nur Handelswaren (kein Bedürfnis, keine Weiterverarbeitung); Schmuck, Möbel, Schwarzpulver offen.~~ (behoben: Kaffee, Möbel, Schmuck, Schwarzpulver; Kakao bleibt bis zur Schokolade Handelsware)
- Schwarzpulver in der Kanonengiesserei: Bestehende Kanonengiessereien stehen ohne Pulver still, bis man es beim Händler kauft (30) oder aus der Karibik holt. Kanonen und damit Kriegsschiffe werden vor der Karibik deutlich teurer.
- Neue Bedürfnisse Kaffee und Möbel treffen bestehende Handwerker und Ingenieure sofort (wie Rum und Zigarren); bis zur eigenen Kette hilft nur der teure Händler.
- ~~Pulvermühle, Möbelschreinerei, Kaffeerösterei und Goldschmiede haben noch keine eigene Form (Standardform der Kategorie).~~ (behoben)
- ~~Hütte der Karibik: Tagelöhner und Pflanzer sehen fast gleich aus.~~ (behoben: Form je Stufe)
- Perle beim Perlentaucher ist klein. Edelholzfäller nutzt die Form des Holzfällers.
- ~~Karibik-Betriebe zeichnen sich mit Standardformen (Feld bzw. Schornstein); eigene Formen für Plantagen, Rumbrennerei, Zigarrenmanufaktur fehlen.~~ (behoben: Hütte, sieben Plantagen, Zigarrenmanufaktur, Perlentaucher, Schwefelgrube als Grube; Rumbrennerei nutzt die Brennerei)
- Pflanzer haben keine eigene Einrichtung fürs Wohlbefinden (Kirche, Gaststätte gibt es nur in der Heimat).
- Kriegsschiffe auf Patrouille verfolgen einen erkannten Piraten ohne Grenze; sie kehren erst zur Patrouille zurück, wenn er versenkt ist oder abzieht. Eine Höchstentfernung von der Patrouillenstrecke fehlt.
- ~~Karibik-Ausbau (19.12.2026): Holzfäller, Fischer, Sägewerk und Werft brauchen dort weiterhin Bauern, die es in der Karibik nur als feste Leute des Hafens gibt; Karibik-Fassungen mit Tagelöhnern wären folgerichtig (Rückfrage).~~ (behoben 20.12.2026)
- ~~Karibik-Ausbau: Kaufleute brauchen Arbeitskleidung, die Baumwollweberei kommt aber erst mit «Textilherstellung» (Industrialisierung) und kostet eine Dampfmaschine aus der Heimat. Grundbesitzer brauchen Schmuck, also Goldbarren aus der Heimat (Münzwesen). Ohne Handelsroute bleiben diese Häuser unvollständig.~~ (behoben 20.12.2026)
- ~~Karibik-Ausbau: Die Polizeiwache der Karibik ist nur Bedürfnis; Diebstahl gibt es dort nicht.~~ (behoben 20.12.2026)
- Karibik-Ausbau: Schule, Universität, Polizeiwache, Papiermühle, Kaffeerösterei, Möbelschreinerei, Goldschmiede und Baumwollweberei stehen in der Hilfe (Gebäude, Produktionsketten) zweimal, weil es eigene Gebäude sind.
- ~~Karibik: Goldbarren im Freihafen (100) sind eine Überbrückung. Ob Gold aus dem Konzept als Vorkommen in die Karibik gehört, ist offen (Rückfrage).~~ (behoben 20.12.2026: Goldmine und Goldschmelze der Karibik, Gold auf der Vulkaninsel)
- Karibik: Gold gibt es nur auf der Vulkaninsel und mit geringer Mindestmenge (4 Kacheln); ob das für Schmuck reicht, im Probespiel prüfen. Die Goldschmelze der Karibik brennt mit Holz statt Kohle (Platzhalter).
- Baumwollweberei der Karibik: ohne Dampfmaschine und ohne Forschung «Textilherstellung» ist Arbeitskleidung dort früher zu haben als in der Heimat (Wolle-Weberei braucht beides).
- Baumwollweberei der Karibik: zweiter Gebäudetyp mit Pflanzern (vom Nutzer bestätigt); ~~braucht eine Dampfmaschine aus der Heimat, was ohne Handelsroute umständlich ist.~~ (behoben 20.12.2026: Bretter und Werkzeug)
- Piraten greifen keine Inseln an (bewusst, Wunsch Nutzer «erst einmal»); Küstenverteidigung fehlt deshalb noch.
- Meldungen überschreiben sich gegenseitig (nur die letzte ist sichtbar); bei Piraten werden Meldungen desselben Augenblicks zusammengefasst, sonst nicht.
- ~~Konkurrent mit Inseln (Schritt 2 nach den Piraten, Wunsch Nutzer) ist noch nicht gebaut; Fragen siehe «Konkurrenten».~~ (behoben 22.12.2026, Schritt 1)
### Konkurrenten (Schritt 1, 22.12.2026)
- Casa Morena startet seit 26.12.2026 erst nach der Forschung «Fahrt in die Karibik». Die bisherigen Messläufe (Einwohner nach 150 min) gelten für sie nicht mehr; ob sie danach schnell genug wächst, um dem Spieler in der Karibik Konkurrenz zu machen, ist nicht gemessen. Seit 26.12.2026 hat sie dafür mehr Startgeld und Startwaren (3000 Münzen, 80 Holz, 40 Bretter, 15 Werkzeug, 30 Fisch); auch das ist ungemessen.
- ~~Schiffe der Konkurrenten sind unsichtbar: Warenausgleich und Besiedlung reisen mit Fahrzeit, aber ohne Schiff auf der Karte; Piraten greifen sie nicht an.~~ (behoben 22.12.2026)
- ~~Konkurrenten haben keine Kriegsschiffe, sie wehren sich nicht gegen Piraten.~~ (behoben 22.12.2026)
- ~~Konkurrenten kaufen Schiffe fertig, ohne Werft.~~ (behoben 22.12.2026: Werft, Material und Bauzeit; Kanonen, Pulver, Kohle aus dem Vorrat.) Ihr Kriegsschiff verbraucht keine Kohle. Pulver können die Heimat-Konkurrenten nur beim Händler kaufen (Schwefel gibt es nur in der Karibik).
- ~~Konkurrenten ohne Werftplatz an der Küste der ersten Insel bekommen keine weiteren Schiffe.~~ (behoben 22.12.2026: Werft auf der ersten Insel mit Platz; vorher bauten die Heimat-Konkurrenten gar keine Werft und blieben bei einem Schiff.)
- Konkurrenten-Startinseln (22.12.2026): Namen (Brandtsinsel, Albrechtsinsel, Isla Morena) und Grösse sind Platzhalter. Die Heimat-Startinseln haben dieselben Prüfungen wie die des Spielers (also auch wenig Lehm); ob das für die KI reicht, zeigt erst ein längeres Spiel.
- ~~Konkurrenten handeln nicht mit dem Händler. Ohne Karibik fehlt den Heimat-Konkurrenten Rum für Arbeiter; ohne Lehm auf der Startinsel steigen sie nicht über Bauern hinaus, bis sie eine Insel mit Lehm besiedeln (Zufall, ob es eine gibt).~~ (behoben 22.12.2026: Handel mit dem Händler per Schiff)
- ~~Der Händler hat unbegrenzten Vorrat und feste Preise.~~ (behoben 22.12.2026: begrenzter Vorrat, Preise nach Vorrat, geteilt mit den Konkurrenten.) Normalstand, Spanne und Nachschub sind Platzhalter; ob der Spieler früh zu wenig Ziegel oder Werkzeug bekommt, zeigt erst das Probespiel.
- Verträge: Nur der Spieler schliesst sie; Konkurrenten bieten nichts an und haben untereinander keine Beziehungen. Ein Bündnis schützt nur, wenn der Verbündete Kriegsschiffe hat und das Spielerschiff in der Nähe seiner Schiffe oder Häfen ist.
- Konkurrenten-Stufen: Auch nach den Änderungen vom 22.12.2026 (ganze Insel für Häuser, Rückbau bei Leutemangel, Stilllegen unwichtiger Betriebe, Mitproduktion für andere Inseln, frühe Werft, Platz schaffen für Einrichtungen) kommen die Konkurrenten in 150 Minuten nicht über Bürger bzw. Pflanzer hinaus; Casa Morena erreichte in einem Lauf einige Kaufleute. Bremsen jetzt: Arztpraxis und Schule fehlen in Reichweite (Material, vor allem Ziegel), Bauern-Arbeitskräfte knapp, Holz in der Karibik, langsame Forschung. Casa Morena hortet weiter Münzen (bis 80 000). Die Ergebnisse schwanken stark je Seed und Ereignissen (Brand). Versuch, die Leistung der Betriebe mit dem Arbeitstempo zu rechnen, machte es schlechter (zu viele Betriebe, Pleite) und wurde zurückgenommen. Forschungsplan (22.12.2026): Bergbau erreichten die Heimat-Konkurrenten vorher in 2 von 6 Läufen (3 Seeds × 2, 150 min), danach in 4 von 6; die Industrialisierung in 2 von 6. Kontor Albrecht erreichte in einem Lauf erstmals Arbeiter. Jetzt bremsen vor allem Ziegel (Arztpraxis, Schule, Schmiede) und Arztpraxen in Reichweite (Umkreis 12, Häuser verteilt über die Insel). Ziegel und Geld (22.12.2026, 6 Seeds × 150 min, Vergleich mit dem Stand davor): Heimat-Konkurrenten zusammen 7819 statt 5676 Bewohner, schwächster Lauf 320 statt 34; Casa Morena 14 312 statt 9395; Bergbau 11 von 12 (vorher 9), Industrialisierung 4 von 12 (vorher 1); Arbeiter nur in einem Lauf. Ursachen waren: Ziegelei bei Leutemangel stillgelegt, Brände ohne Feuerwache (Siedlung fast ganz zerstört), danach Pleite ohne Ausweg, weil billige Bauten das Geld für die Feuerwache aufbrauchten und Häuser an der Münzreserve scheiterten. Offen: Ergebnisse schwanken je Seed stark; Arbeiter und höher bleiben selten; Casa Morena hortet in manchen Läufen über 100 000 Münzen. Bauern und Karren (22.12.2026): Fisch und Schnaps fehlten oft neben vollen Betrieben, weil alle Karren unterwegs waren (Brandt: 14 Fischer mit vollem Ausgangslager, Inselvorrat 0), und die Bauern waren knapp, während Hunderte Bürger ohne Arbeit waren. Mit Lagerausbau und Rückbau: Heimat zusammen 11 907 statt 7819 Bewohner, Industrialisierung 9 von 12 (vorher 4). Arbeiter weiterhin kaum (0 von 12 im Endstand). Jetzt bremsen Arztpraxis und Schule in Reichweite (20–30 Bürgerhäuser ohne) und Ziegel. Zwei Versuche schlugen fehl und sind zurückgenommen: Ziegelbedarf für wartende Aufstiege und Einrichtungen mitrechnen (Heimat −6 %), Einrichtungen in der Wunschliste vor die Waren (−32 %).
- ~~Ereignisse (Brand, Sturm, Diebstahl) treffen nur den Spieler.~~ (behoben 22.12.2026)
- ~~Die KI baut eine Abwehr erst, nachdem ein Ereignis zugeschlagen hat; Ereignisse der Konkurrenten melden sich beim Spieler nicht.~~ (behoben 22.12.2026: vorsorgliche Feuerwache ab 12 Häusern, Meldung bei Brand auf bekannten Inseln). Jäger baut sie nicht (wilde Tiere zerstören nichts).
- ~~Die KI hortet Münzen.~~ (behoben 22.12.2026: mit viel Geld mehrere Bauten je Denkschritt, Kriegsschiffe, Händlerhandel; Probelauf 90 min: 300–3500 Münzen)
- Die KI ist einfach (Wunschliste). Sie legt manchmal mehr Feuerwachen und Papiermühlen an als nötig.
- ~~Ist der Wald der Startinsel ausgeschöpft, blieb ein Konkurrent ohne Holz stecken.~~ (behoben 22.12.2026: Holzfäller auch mit Viertelausbeute, fehlender Rohstoff lenkt die Besiedlung, fehlendes Baumaterial kauft er früher beim Händler, Besiedlung auch mit weniger Ladung)
- In Probeläufen (Seed a, «Mittel», mit allem) hatten die Konkurrenten nach 90 min 640–780 Bewohner und 2–4 Inseln. Ob sie dem Spieler zu schnell oder zu langsam sind, zeigt erst das Probespiel. Ein grosser Brand kann einen Konkurrenten weit zurückwerfen (in einem Lauf vor der Vorsorge-Feuerwache von 250 auf 90 Bewohner).
- Rechenzeit: Mit drei Konkurrenten kostet eine Sekunde Spielzeit im Mittel etwa 14 ms (Probelauf 120 min; Casa Morena wächst auf 1500 Bewohner, die Heimat-Konkurrenten auf 600). Teuer sind Karren-Wege, Siedlungsrechnung und Seewege. Bei 4× kann es auf langsamen Rechnern ruckeln. Ein gröberer Rechenschritt (`step` 2) bremst die Konkurrenten stark (ungeklärt, warum); bleibt bei 1.
- Ansehen: sinkt durch Besiedlung auf ihrer Karte, steigt durch Handel und wenn man einen Piraten versenkt, der eines ihrer Schiffe jagt (+8). Werte sind Platzhalter.
- ~~Konkurrenten-Häfen sind keine Halte für Handelsrouten; Handel geht nur von Hand im Schiffsfenster.~~ (behoben 22.12.2026)
- ~~Route am Hafen eines Konkurrenten kauft zu jedem Preis.~~ (behoben 22.12.2026: höchstens zum Händlerpreis.) Ist das Ansehen zu tief, fährt die Route leer weiter.
- ~~Gebäude eines Konkurrenten anklicken zeigt nur eine Meldung, kein Fenster.~~ (behoben 22.12.2026: öffnet das Fenster «Konkurrenten» mit Gebäude und Schiffen)
- Liegt ein Schiff am Hafen eines Konkurrenten, greifen Piraten es dort nicht an (wie am eigenen Hafen).

- ~~Werft baut nur eine Schiffsart, Bauzeit (60 s) zu kurz.~~ (behoben: vier Schiffsarten, Bauzeiten 120–360 s)
- ~~Das Dampfschiff verbraucht keine Kohle.~~ (behoben: 1 Kohle je 30 s Fahrt aus der Ladung, ohne Kohle nur Segel)
- Auf Reisen über den Kartenrand (Rheintor) verbraucht das Dampfschiff keine Kohle und reist gleich schnell wie andere Schiffe.

- ~~Schiffe zu schnell (Rückmeldung Nutzer 18.12.2026; Startboot 6, Handelsschiff 8 Kacheln/s).~~ (behoben: 20 % langsamer, 4,8 / 6,4)
- ~~Wege lassen sich nicht ins Gebirge bauen; Minen und Alp im Gebirge blieben ohne Verbindung.~~ (behoben: Wege im Gebirge erlaubt, Aufschlag 5 Münzen + 1 Holz je Kachel)
- Die Bauleiste zeigt beim Weg nur die Grundkosten; den Aufschlag im Gebirge nennen nur die Hilfe und die Fehlermeldung, wenn Holz fehlt. Auch die Gesamtkosten eines Bauplans (Kopieren) enthalten den Aufschlag nicht, die Prüfung beim Bauen aber schon.

Offene Schwächen, nach Bereich geordnet. Behobene Punkte werden gestrichen.

### Wohlbefinden
- Marktplatz: Der Supermarkt fehlt noch, er braucht ein späteres Zeitalter. Der Marktplatz ist mit dem ersten Bauernhaus frei, also praktisch ab Spielbeginn.
- Konkurrenten bauen keine Einrichtungen fürs Wohlbefinden (Kirche, Gaststätte, Marktplatz, Badehaus, Friedhof).
- Die Nebenwirkung des Bordells (doppelte Seuchengefahr) habe ich gewählt; im Plan stand nur «mit Nebenwirkung (Krankheit, Unruhe)». Unruhe (Randale) wirkt noch nicht.
- Kategorie «Wohlbefinden» ist mit 10 Gebäuden voll; das Gefängnis steht deshalb unter «Öffentlich».
- Zirkus, Park und Gefängnis brauchen weder Waren noch Arbeitskräfte; Ingenieure arbeiten weiterhin nirgends (das Theater beschäftigt Handwerker).
- Das Gefängnis hebt nur das Wohlbefinden; gegen Randale oder Diebstahl wirkt es nicht.
- Leichter Anfang: Die Versorgungsangabe im Gebäudefenster rechnet mit dem vollen Schnapsverbrauch; am Anfang reicht ein Betrieb also für mehr Bewohner, als angezeigt. Grenze (100 Einwohner) und Anteil (50 %) sind Platzhalter.
- Kriegsschiffe kosten jetzt 4 Kanonen (Kanonengiesserei). Bis die Kette läuft, gibt es Kanonen nur beim Händler. Mengen Platzhalter, nicht im Probespiel geprüft.
- ~~Bestehende Spielstände: Kirche und Gaststätte liessen sich nicht bauen, obwohl die Forschung schon erforscht war~~ (behoben: beim Laden werden Gebäude erforschter Forschungen freigeschaltet)
- Bestehende Spielstände: Liegen Betriebe nahe an Wohnhäusern, sinken die Steuern sofort nach dem Laden. Es gibt keinen Übergang.
- Mengen (5 % je Punkt, Grenzen, Auszug ab −6, Reichweiten) sind Platzhalter und nicht im Probespiel geprüft.
- Das Wohlbefinden wird jeden Schritt für alle Häuser neu berechnet. Bei sehr grossen Städten kann das bremsen (nicht gemessen).
- Gruben (Lehm, Sand, Zement) zählen als störende «Minen». Das ist meine Auslegung, nicht ausdrücklich gewünscht.
- Statistik und Fenster «Gebäude» zeigen das Wohlbefinden noch nicht zusammengefasst, nur das Hausfenster.

### Schwierigkeit und Geld
- Geldbalance auf Mittel: erst zu schwer (60 Bauern +30/min), nach Steueranhebung zu leicht (+120/min). Jetzt alte Steuern mit gesenktem Unterhalt: etwa +60/min für 60 Bauern, +70/min für 60 Bürger. Höhere Stufen nicht nachgerechnet.
- Betriebe, die nur langsamer arbeiten (zu wenig Arbeitskräfte, wenig Rohstoffe), zahlen weiter vollen Unterhalt; nur ganz stehende zahlen die Hälfte.
- ~~Die Münzprägerei erscheint nicht als Einnahme in der Aufschlüsselung (Statistik «Münzen»), nur Steuern.~~ (behoben: zählt in Einnahmen und Saldo der Kopfzeile)
- Die Versorgungsangabe gilt bei vollem Betrieb; Rohstoffe in Reichweite und fehlende Arbeitskräfte senken sie. Waren als Baumaterial (Ziegel, Bretter) haben keine solche Angabe.
- «Zu viel …» erscheint erst, wenn das Inselllager bei dieser Ware ganz voll ist.
- Die Schwierigkeit lässt sich mitten im Spiel ändern; das verändert Steuern und Unterhalt sofort (lädt zum Umschalten ein).

### Fähren
- Die Entfernung zwischen den Inseln spielt keine Rolle; jeder Anleger verbindet sofort mit allen anderen. Keine Fahrzeit, kein sichtbares Fährschiff.
- Es gibt keine Höchstzahl an Pendlern; der ganze Verbund teilt alle Arbeitskräfte.
- Täler der Schweiz haben keine Küste und können nicht mitmachen.
- Kosten (500 Münzen, 8 Bretter, 6 Ziegel) und Unterhalt (25/min) sind Platzhalter. Der Fähranleger hat noch keine eigene Form (Holzplanken wie die Anlegestelle, Kürzel «FÄ», andere Farbe).

### Ereignisse
- Randale und Seuche: Die Konkurrenten bauen keine Abwehr gezielt dagegen (nur gegen Brand, wilde Tiere, Diebstahl); Polizeiwache und Arztpraxis stellen sie nur als Bedürfnis ihrer Bewohner. Da sie keine Einrichtungen fürs Wohlbefinden bauen, kann Randale sie öfter treffen.
- Randale gibt es erst mit der Polizeiwache (Arbeiter). Davor bleibt schlechtes Wohlbefinden ohne diese Folge. Mein Entscheid, damit es eine Abwehr gibt; nicht ausdrücklich so gewünscht.
- Seuche: Die Abwehr hat einen festen Umkreis (12), auch für das Krankenhaus, dessen Versorgungsreichweite 16 ist. In der Karibik gibt es weder Arztpraxis noch Seuche.
- Eine Seuche kann ein Haus mehrmals hintereinander treffen; die Toten summieren sich (mindestens ein Bewohner bleibt).
- Brände springen auch über einen Weg (Lücke 1 Kachel). In dichten Wohnvierteln ohne Feuerwache kann so ein ganzes Viertel abbrennen. Werte (alle 15 s, Lücke 1) sind Platzhalter.
- Brände aus Spielständen vor der Ausbreitung springen nicht über.
- ~~Eine Feuerwache, die nach dem Ausbruch gebaut wird, löscht den laufenden Brand nicht.~~ (behoben)

### Statistik
- Der Verlauf wird nicht gespeichert; nach dem Laden beginnt er leer.
- Höchstens 3 Waren gleichzeitig im Liniendiagramm; Waren mit sehr verschiedenen Mengen teilen sich eine Achse (kleine Werte liegen flach unten).
- Ein Wert alle 10 s, höchstens 1 Stunde. Längere Spielverläufe sind nicht sichtbar.
- Keine Produktion/Verbrauch je Ware getrennt, nur die Netto-Veränderung des Vorrats.
- ~~Keine Tabellenansicht der Werte (nur Hover).~~ (behoben: aufklappbare Tabelle unter jedem Verlauf, ein Wert je Minute, höchstens 15). Die Balken (Veränderung, Münzen) haben weiterhin keine Tabelle.

### Nebel
- Der Nebel kehrt nicht zurück, wenn ein Schiff wegfährt. Erkundetes Meer bleibt immer offen (wie in Anno; offen, ob gewünscht).
- Die weichen Ränder lassen bis zu einem halben Nebelfeld (4 Kacheln) Meer durchscheinen, das noch nicht erkundet ist.
- Schiffe fahren um unentdeckte Inseln herum, obwohl dort scheinbar Meer ist. Die Wegfindung kennt das Land schon.

### Hafen, Lager, Anlegestellen
- Der Hafen ist 2×2 wie das alte Lager (wegen der Testkarten). Grösse, Kosten und Bewohnerzahl (10 Bauern) sind Platzhalter.
- Neu besiedelte Inseln haben zuerst nur die 10 Bauern des Hafens als Arbeitskräfte.
- Laden und Entladen geschieht sofort, eine Ladezeit gibt es nicht.
- Lager-Ausbaustufen (Grosses Lager, Handelslager): Kosten, Karrenzahl und Lagerplatz (+75, +100 statt +50) sind Platzhalter.
- ~~Ein ausgebautes Lager sieht auf der Karte gleich aus wie ein einfaches~~ (behoben: mehr Kisten, Handelslager mit Fahne). Der Unterschied ist klein und erst ab Zoom 6 sichtbar.
- ~~Abreissen erstattet nur den Anteil der Grundkosten, nicht die Ausbaukosten.~~ (behoben: gleicher Anteil auch für den Ausbau.) Kopieren (C) übernimmt die Ausbaustufe nicht.
- Der Hafen und der Handelsposten lassen sich nicht ausbauen.

### Schiffe und Karte
- Flotten: Selbstversorgung läuft je Schiff (ein Schiff fährt allein zur Werft); Schiffe einer Flotte können sich am Ziel überlappen, wenn wenig Platz ist; die Flotte reist nicht gemeinsam über den Kartenrand. Rahmenwahl nur mit Umschalttaste (ohne sie verschiebt Ziehen die Karte).
- Mindestbestand gilt je Insel, nicht je Route. Eine Route kann keinen eigenen, höheren Mindestbestand haben.
- ~~Mindestbestand stellt man nur im Hafen ein~~ (behoben: auch in Lagern und Anlegestellen). In der Warenübersicht geht es noch nicht.
- Die Route eines Schiffs ist auf der Karte nicht eingezeichnet; nur der aktuelle Fahrweg des gewählten Schiffs.
- Mehrere Schiffe auf einer Route fahren unabhängig. Sie warten nicht aufeinander und verteilen sich nicht gleichmässig.
- Kann ein Schiff einen Halt nicht erreichen, hält die ganze Route an, auch für die anderen Schiffe.
- ~~Im Routenfenster ist die Warenauswahl eine lange Liste mit allen Waren, auch solchen, die es noch nicht gibt.~~ (behoben: nur Waren im Vorrat oder an Bord, von freigeschalteten Gebäuden, von erreichbaren Märkten oder schon in einer Route)
- ~~Im Routenfenster sprang die Warenauswahl zurück oder verschob sich beim Anklicken (Neuzeichnen, Liste hing vom Bestand ab); man traf die falsche Ware.~~ (behoben: Liste wächst nur noch, Eingaben bleiben beim Neuzeichnen, kein Neuzeichnen unter der Maus)
- ~~Mindestbestand im Hafen: Nach zwei Waren liess sich keine weitere festlegen; die Auswahl sprang auf die erste Ware zurück und überschrieb sie.~~ (behoben: Pfeil- und Buchstabentasten in Auswahllisten lösten Spieltasten aus und wählten nichts; zudem bleiben Eingaben im Gebäudefenster beim Neuzeichnen erhalten)
- ~~Einrichtungen: Handwerker haben vor Krankenhaus und Universität kein Einrichtungs-Bedürfnis.~~ (behoben: bis dahin Arztpraxis und Schule)
- ~~Die Universität verbraucht Brillen, die es erst spät gibt.~~ (behoben: 2 Papier)
- Sobald «Heilkunde» oder «Schulwesen» erforscht ist, sinkt die Höchstzahl der Bewohner bestehender Bürger- und Arbeiterhäuser ohne Einrichtung in Reichweite (gewollt wie bei Anno, aber spürbar in alten Spielständen).
- ~~Arztpraxis, Schule, Krankenhaus, Universität und Papiermühle haben noch keine eigene Form.~~ (behoben)
- Kartoffelfelder auf Weide nehmen Schaffarm und Alp den Platz weg.
- Solange die Maus über dem Routenfenster liegt, aktualisieren sich Zustand und Schiffsziele dort nicht (erst nach einem Klick oder wenn die Maus das Fenster verlässt).
- Schiffe sind doppelt so schnell (Boot 6, Handelsschiff 8 Kacheln/s). Quer über die Karte dauert es mit dem Boot noch etwa 1 Minute bei 1×. Ob das passt, zeigt erst das Probespielen.

### Bauleiste und Bedienung
- ~~Schiffsfenster am Händler: Mit der Spalte «Vorrat» waren die Knöpfe «Kaufen» abgeschnitten~~ (behoben 26.12.2026: Fenster am Markt 420 px breit).
- Die Kategorie «Werkstoffe» nähert sich der Grenze von 10 Gebäuden.
- Die Kategorie «Rohstoffe» ist mit Kupfermine, Zinkmine und Zementgrube voll (10 Gebäude). Weitere Rohstoffbetriebe brauchen eine neue Kategorie.
- Die Bauleiste hat jetzt 10 Kategorien (neu «Schweiz») und bricht in zwei Zeilen um. ~~Kategorien ohne baubares Gebäude (z. B. «Fabriken» im Mittelalter) werden trotzdem angezeigt.~~ (behoben: ausgeblendet, bis das Zeitalter erreicht ist)
- Kopierte Häuser sind wieder Stufe 1. Das ist gewollt, sonst liesse sich der Aufstieg umgehen; trotzdem im Blick behalten.

### Schweiz (Schritt 1)
- ~~Das Rheintor öffnet das Tal schon, wenn ein Schiff es sichtet~~ (behoben: Das Tal öffnet sich beim ersten Ankommen am Rheintor).
- Waren gelangen vom Schiff am Rheintor sofort ins Tal. Einen Weg vom Tor ins Tal (Fluss, Säumer) gibt es noch nicht.
- Handelsrouten mit Halt am Rheintor laden und entladen immer am Lager des Tals, nie am Markt. Kaufen und Verkaufen am Markt geht nur von Hand.
- ~~Der Handelsposten steht am Talrand nahe dem Gebirge~~ (behoben: steht jetzt ein Viertel tief im Tal, `entryDepth`). Der Talrand ist Gebirge mit viel Stein.
- ~~Ausserhalb des Tals nur graue Fläche, «Unerforscht»~~ (behoben: Gebirge mit Gipfeln, abgedunkelt; Anzeige «Gebirge»). Der rechteckige Rand des Tals ist in der Übersicht noch sichtbar.
- In der Schweiz gibt es keine Wohnhäuser. Arbeitskräfte sind nur die 20 festen Leute des Handelspostens (Alp 6 + Käserei 8).
- ~~Das Rheintor sieht auf der Karte aus wie der Händler~~ (behoben: liegt nicht mehr auf der Seekarte, erreichbar über den Kartenrand und die Weltkarte).
- ~~Das Rheintor ist vor der Forschung unsichtbar und ohne Hinweis auf die Lage~~ (behoben: Weltkarte, Taste K; vor der Forschung grau mit Hinweis).
- Die Kamera je Karte wird nicht gespeichert; nach dem Laden zeigt das Spiel die Seekarte.
- Beim Öffnen eines Tors nimmt das Spiel das erste Hafen-Gebäude, das auf dieser Karte erlaubt ist. Mit mehreren Talarten (Posten unterschiedlich) neu prüfen.
- Preise am Rheintor, Startwaren, Mengen von Alp und Käserei sind Platzhalter.
- Die Weltkarte ist eine schematische Übersicht (Kästen für Seekarte und Rheintor), keine gezeichnete Karte.
- Ein Schiff kommt zurück, wo es die Karte verlassen hat. Schiffe auf Routen fahren zum nächstgelegenen Rand, auch wenn ein anderer Rand näher am nächsten Halt läge.
- Die Rückfrage am Kartenrand kommt nur bei Schiffen ohne Route und erst wieder, wenn das Schiff den Rand verlassen hat («Hierbleiben»).
- Die Reise ist ohne Risiko und kostet nichts; unterwegs ist das Schiff nicht steuerbar und nicht abzubrechen.
- In alten Spielständen mit schon geöffnetem Tal bleibt der Handelsposten im Norden stehen; nur neue Spiele haben ihn im Süden.
- Ein Schiff am Rheintor findet man nur über die Weltkarte (K) oder das Schiffsfenster, nicht auf einer Karte.
- Die Schweizer Karte sieht nicht nach der Schweiz aus: ein zufällig erzeugtes Tal (90×70) als Rechteck in einer grauen Fläche (160×120). Keine Umrisse, keine Alpen als Kette, keine Flüsse, keine anderen Landesteile.
- Das Tal ist nach Seed zufällig, nicht von Hand gestaltet; Weide, Acker und Wald liegen verstreut.
- ~~Der Handelsposten steht am Nordrand, H zeigt leere Fläche~~ (behoben). Die Kamera bleibt auf der Schweizer Karte nahe den entdeckten Tälern (12 Kacheln Rand); ganz herausgezoomt sieht man trotzdem die ganze Karte.

### Wohnhäuser
- Beim Rückbau gibt es das Baumaterial des Aufstiegs nicht zurück (von mir so gesetzt, nicht entschieden). Rückbau geht nur Haus für Haus, nicht für mehrere auf einmal.
- Es gibt keine Sperre gegen den Aufstieg (wie in Anno); wer eine Stufe halten will, muss nach jedem Aufstieg zurückbauen.

### Übersicht und Gebäudefenster
- Effizienz im Fenster «Gebäude» ist ein Mittelwert der Betriebe in Betrieb; stillgelegte zählen nicht, stehende mit 0 %. Wohnhäuser, Hafen und Lager haben keine Effizienz («–»).
- ~~«zeigen» springt nur zum ersten betroffenen Gebäude eines Typs, nicht der Reihe nach durch alle.~~ (behoben)
- Ein Bedürfnis gilt unter 90 % als nicht erfüllt (gelb). Bei vielen Häusern meldet die Übersicht das fast immer, das kann zu viel Gelb werden.
- ~~Das Fenster «Gebäude» zeigt keine Schiffe und keine Karren.~~ (behoben) Es merkt sich die gewählte Insel nur, solange es offen ist. Ein Karren auf dem leeren Rückweg zählt als «unterwegs».
- Grenzen der Farben (Rohstoffe unter 75 % gelb, Effizienz ab 90 % grün, ab 50 % gelb) sind gesetzt, nicht erprobt.

### Logistik (Baustellen und Karren)
- Karren nehmen pro Fahrt nur eine Ware mit und fahren danach immer zum eigenen Lager zurück. Sammelfahrten gibt es nicht.
- Karren fahren nur über Wege, nicht durch Lager oder Hafen hindurch. Gebäude, die nur über ein anderes Lager verbunden sind, erreicht nur dessen Karren.
- Der Vorrat ist weiterhin einer je Insel: Ein Karren nimmt Ware «aus dem Lager», auch wenn sie in einem anderen Lager der Insel liegt.
- Karren behindern sich nicht, es gibt keine Staus und keine Ausweichstellen.
- Wohnhäuser, Schiffe, Werft und Hausaufstieg nehmen direkt aus dem Vorrat, ohne Karren (so entschieden).
- Die Produktion ist durch die Fahrten langsamer geworden. Mengen, Karrenzahl, Tempo (2,5 Kacheln/s), Ladung (4), Ausgangslager (6) und Bauzeiten sind Platzhalter, nicht durchgespielt.
- ~~Die Bauleiste markiert Gebäude weiter als «zu teuer», wenn Material im Vorrat fehlt, obwohl die Baustelle trotzdem gesetzt werden kann.~~ (behoben: blass nur bei fehlenden Münzen, orange gestrichelt bei fehlendem Material)
- Freie Karren suchen jede Sekunde nach Arbeit. Bei sehr vielen Gebäuden ist die Rechenlast nicht gemessen.
- ~~Bei «Abreissen» eines fertigen Gebäudes geht der Inhalt seines Ein- und Ausgangslagers verloren.~~ (behoben: geht in den Vorrat der Insel, auch über den Lagerplatz hinaus)

### Warenverlauf
- Der Pfeil misst die tatsächliche Veränderung der letzten Minute. Einmalige Ereignisse (Bauen, Laden aufs Schiff) wirken eine Minute lang wie ein Dauertrend.
- ~~Die Warenübersicht zeigt nicht, welche Betriebe wie viel beitragen~~ (behoben: Tooltip mit Herstellung, Verbrauch der Betriebe und der Bewohner, jetzt pro Minute). Schiffe, Bau und Aufstieg fehlen darin; mit Logistik kann die Ware noch im Ausgangslager liegen, darum weicht der Pfeil davon ab.
- ~~«Jetzt» im Gebäudefenster ist eine Momentaufnahme~~ (behoben: dazu «Letzte Minute» mit den wirklich fertigen Arbeitsgängen; nicht gespeichert, nach dem Laden erst nach einer Minute sichtbar). Langsame Betriebe (z. B. Goldmine 150 s) zeigen dort oft 0 oder 1.
- ~~Zahlen erscheinen mit Punkt statt Komma (2.0 statt 2,0).~~ (behoben)
- ~~Ist das Lager voll, zeigt der Pfeil «→», obwohl mehr hergestellt würde.~~ (behoben)

### Spielhilfe
- Der Text «Spielablauf» ist von Hand geschrieben (src/ui/helpPanel.js). Ändern sich Regeln, muss er nachgeführt werden. Ketten, Gebäude, Waren und Stufen kommen dagegen aus den Daten.
- Das Hilfefenster deckt einen grossen Teil der Karte ab.
- ~~Die Legende zeigt die Hausfarben nur des ersten Zeitalters.~~ (behoben: Tabelle Stufe × Zeitalter)
- ~~Aus dem Gebäudefenster führt noch kein Knopf direkt zur passenden Kette in der Hilfe.~~ (behoben: springt zur ersten Kette mit dem Gebäude und markiert alle)

### Grafik
- Häuser aller Stufen haben dieselbe Form (Satteldach); die Stufe zeigt nur die Farbe.
- Eigene Formen haben alle Gebäude ausser: Ziegelei, Münzprägerei, Metzgerei, Jäger, Anlegestelle (Rechteck mit Buchstaben) sowie die Höfe (Kartoffel, Weizen, Hopfen, Schweine, Schafe), die alle als Feld mit Scheune erscheinen. Schweine- und Schaffarm sehen also aus wie Äcker.
- Mehrere Fabriken teilen dieselbe Halle (Sheddach) und unterscheiden sich nur durch das kleine Zeichen im Hof; Messinghütte und Goldschmelze nur durch die Farbe der Barren.
- Minen sehen alle gleich aus; nur die Farbe der Ladung in der Lore unterscheidet das Erz, und die ist klein.
- Die Mälzerei hat dieselbe Form wie die Brauerei.
- Gedrehte rechteckige Gebäude zeichnen ihre Form einfach gestreckt, nicht gedreht.
- Die Küste ist kantig (Kachel für Kachel), es gibt keine weichen Uferlinien oder Brandung.
- Rauch und Wellen bewegen sich nur, wenn das Spiel läuft; Wellen sind fest, nicht animiert.
- Wege sind schmale Bänder; Kreuzungen und Anschlüsse an Gebäude sind einfache Rechtecke.

### Produktionsketten
- ~~Produktionsketten (Prüfung 19.12.2026), unlogisch: Kanonengiesserei braucht Schwarzpulver (Pulver ist Munition, nicht Gussmaterial); Schwarzpulver ohne Salpeter (Hauptbestandteil); Universität verbraucht Brillen; Münzprägerei nimmt Golderz statt Goldbarren, obwohl es die Goldschmelze gibt; Schreibstube verbraucht Holz statt Papier.~~ (behoben: Kanonen nur aus Stahl und Kohle, Pulver ist Munition des Kriegsschiffs; Salpetersiederei; Universität braucht 2 Papier; Münzprägerei nimmt Goldbarren, Goldschmelze mit «Münzwesen»; Schreibstube braucht Papier, Papiermühle von Anfang an)
- Nach der Kettenänderung: In bestehenden Spielständen steht die Schreibstube, bis eine Papiermühle läuft; Kriegsschiffe schiessen erst, wenn sie Schwarzpulver geladen haben. Der Spielbeginn braucht ein Gebäude mehr (Papiermühle) für die Forschung.
- ~~Salpetersiederei hat keine eigene Form (Grube); kein Händler kauft oder verkauft Salpeter.~~ (behoben)
- Polizeiwache: Mit dem ersten Arbeiterhaus brauchen alle Arbeiterhäuser sofort eine Polizeiwache; ohne sie sinkt die Bewohnerzahl, bis man eine gebaut hat. In der Schweiz gibt es weder Polizei noch Diebstahl (Karibik seit 20.12.2026 mit eigener Polizeiwache).
- Produktionsketten, vereinfacht (bewusst hinnehmbar): Bier aus Weizen statt Gerste; Giesserei macht direkt Stahl; Ziegelei, Glashütte und Seifensiederei ohne Brennstoff bzw. Zusatzstoffe; Papier aus Holz; Arztpraxis verbraucht Schnaps.

### Spielbalance
- Probespiel des Nutzers (bis Stufe Handwerker, Forschung Messingguss/Glühlicht): Steuern −10 %, Schnaps −10 %, Forschung −20 % angepasst. Die Münzprägerei (250 Münzen je Gang) ist unverändert und kann das Geld weiter leicht machen. Ab wann es nach der Anpassung passt, zeigt erst das nächste Probespiel.
- Forschung verlangsamt (Schreibstube 1 Punkt alle 150 s). Jede Schreibstube zählt weiter voll; mit vielen Schreibstuben bleibt die Forschung schnell. Nicht durchgespielt.
- Die Ware «Stein» wird weder hergestellt noch gebraucht (in der Hilfe unter «Waren» sichtbar).
- Alle Mengen, Preise, Zeiten, Arbeitskräfte und Forschungskosten sind Platzhalter.
- Niemand hat das Spiel bis zur Industrialisierung durchgespielt. Ob der Weg dorthin zu lang oder zu kurz ist, ist unbekannt.
- Stufe 5 Ingenieure: Bedürfnisse sind alle Handwerker-Waren plus Brillen, Glühbirnen, Taschenuhren, Nähmaschinen. Die neuen Fabriken arbeiten mit Handwerkern; Ingenieure arbeiten noch in keinem Gebäude. Forschungsnamen (Betonbau, Messingguss, Glühlicht, Feinmechanik), Rezepte und alle Werte sind von mir gesetzte Platzhalter, nicht durchgespielt.
- Messing braucht Kupfer und Zink, beides gibt es nur auf der Felseninsel. Ohne Besiedlung dort bleiben nur Händlerkäufe.
- Mit den Arbeitskräften ist der Spielbeginn härter geworden. Der Hafen mildert das, aber das ist nicht durchgespielt.

### Tests und Prüfung
- Hafenbewohner und Arbeitskräfte sind in den meisten Tests abgeschaltet (tests/helpers.js). Das Zusammenspiel prüfen nur tests/workforce.test.js und tests/harbor.test.js.
- Im Browser nur kurz geprüft (nicht durchgespielt):
  - Arbeitskräfte mit verbundenen Häusern.
  - Anlegestellen und Besiedeln mit dem Hafen.
  - Aufdecken des Nebels während der Fahrt.
  - Gesamtkosten in der Kopiervorschau.
