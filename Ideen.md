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

Nötig wären in jedem Fall:
- eine zweite Regionsdatei,
- eine eigene Karte je Region mit Umschalten,
- eine Verbindung zwischen den Regionen (Schiff fährt eine Weile),
- Waren, die nur dort wachsen, mit Bedarf in der Heimat,
- eine Forschung, die die Fahrt freischaltet.

### Idee des Nutzers: Die Schweiz als neue Region

Man fährt mit dem Schiff und gelangt über die vier grossen Flüsse in die Schweiz: Ticino (Tessin), Inn (zur Donau),
Rhein und Rhone. In der Schweiz sind die Landesteile durch die Alpen getrennt. Jeder Teil hat eigene Spezialitäten,
Waren werden über die Pässe getauscht. Die Spezialitäten (genannt: Schokolade, Käse, Uhren) sind Luxusgüter,
die in die Heimat gebracht werden.

**Einschätzung (Claude):**
- Passt zum Konzept: Gebiet = Tal, Verbindung = Pass/Saumpfad, Transportmittel = Säumer/Karren. Die Begriffe sind seit Beginn so angelegt.
- Täler mit Stärke und Mangel ergeben Handel über die Pässe. Das ist der spielerisch stärkste Teil.
- Gross: neue Karte mit Umschalten, Flüsse (werden bisher nicht erzeugt), Pässe, neue Transportmittel, neue Ketten. Grösste Etappe bisher, deshalb in spielbare Schritte schneiden.

**Probleme, die vor dem Bauen zu klären sind:**
- Überschneidung mit Etappe 8 (historische Schweizer Kampagne, handgebaute Karte, Pässe, Sprachregionen).
  - A (Empfehlung): Schweiz als Region in Etappe 7 im freien Spiel mit erzeugter Karte. Die Kampagne in Etappe 8 nutzt dieselben Regeln mit handgebauter Karte.
  - B: Etappe 7 und 8 zusammenlegen.
- Uhren gibt es schon: Taschenuhren sind Bedürfnis der Ingenieure und werden in der Heimat gemacht (Goldschmelze → Uhrenwerkstatt). Sollen Uhren eine Schweizer Spezialität sein, müsste die Uhrenwerkstatt in die Schweiz wandern.
- Die Schweiz hat kein Meer, die vier Flüsse münden in verschiedene Meere; die Heimatkarte hat nur eines. Möglichkeiten:
  - Abstrakt (Empfehlung): Verbindung «Fahrt in die Schweiz» vom Heimathafen mit Fahrzeit; auf der Schweizer Karte vier Flussmündungen am Kartenrand, jede führt in einen anderen Landesteil.
  - Zuerst nur ein Fluss (z. B. Rhein), die anderen später.
  - Echt modelliert auf der Heimatkarte (aufwendig, geografisch nicht stimmig).
- Neue Fortbewegung: Flussschiffe (klein, nur Flüsse und Seen) und Säumer/Karren über die Pässe (wenig Ladung, langsam).

**Ideen zur Spielmechanik:**
- Jedes Tal hat eine Stärke und einen Mangel (z. B. Weiden, aber kein Holz), sonst entsteht kein Handel.
- Pässe als Engpass: wenig Tragkraft. Später ausbaubar per Forschung (Saumpfad → Fahrstrasse → Tunnel).
- Winter sperrt Pässe (bräuchte Jahreszeiten, gibt es noch nicht).
- Schokolade braucht Kakao von aussen (Händler oder später eine weitere Region) plus Milch aus einem Schweizer Tal. Verbindet die Regionen.
- Käse über Alpwirtschaft: Kühe im Sommer auf der Alp, im Winter im Tal (passt zu Jahreszeiten, geht auch ohne).
- Bewohner: eigene Siedlungen mit eigenen Stufen (wie Anno, mehr Arbeit) oder reine Produktionsstandorte. Die Sprachregionen aus dem Konzept könnten die Täler unterscheiden.
- Welche Spezialität aus welchem Tal kommt und ab wann, wird nicht aus dem Gedächtnis ergänzt: Vorgabe des Nutzers oder bewusste Recherche mit Quellen. Für das freie Spiel genügt eine grobe, nicht historische Aufteilung.

**Mögliche Reihenfolge (jeder Schritt spielbar):**
1. Zweite Region mit Umschalten: Karte «Schweiz», Fahrt dorthin per Forschung, ein Tal am Rhein, eine Spezialität (z. B. Käse), Rückfahrt mit Ware in die Heimat.
2. Flüsse und Flussschiffe innerhalb der Schweiz.
3. Zweites Tal und erster Pass mit Säumern.
4. Weitere Täler, Mündungen und Spezialitäten (Schokolade, Uhren).
5. Eigene Stufen oder Sprachregionen, falls gewünscht.
6. Winter und Passausbau, falls gewünscht.

**Offene Fragen an den Nutzer:**
1. Variante A oder B (Verhältnis zu Etappe 8)?
2. Flüsse: abstrakt mit vier Mündungen, zuerst ein Fluss, oder echt modelliert?
3. Uhrenwerkstatt aus der Heimat in die Schweiz verlegen?
4. Eigene Bewohner und Stufen in der Schweiz oder nur Produktionsstandorte?
5. Kakao vom Händler oder aus einer späteren Region (z. B. Karibik)?
6. Jahreszeiten mit Winter-Passsperre: ja, später oder nein?
7. Wie viele Täler am Ende (z. B. 4 bis 6)?
8. Welche Spezialität in welchem Landesteil?

### Weitere offene Punkte für andere Regionen
- Welche Waren und Ketten (Produktionsketten-PDF des Nutzers)?
- Piraten jetzt oder erst mit dem Krieg (Etappe 9)?

## Probespielen und Abstimmung

Alle Mengen, Preise, Zeiten und Arbeitskräfte sind Platzhalter. Noch niemand hat bis zur Industrialisierung gespielt.
Ein Durchgang mit Notizen, wo es hakt oder zu lange dauert, wäre wertvoll.

## Bekannte Schwächen

Offene Schwächen, nach Bereich geordnet. Behobene Punkte werden gestrichen.

### Nebel
- Der Nebel kehrt nicht zurück, wenn ein Schiff wegfährt. Erkundetes Meer bleibt immer offen (wie in Anno; offen, ob gewünscht).
- Die weichen Ränder lassen bis zu einem halben Nebelfeld (4 Kacheln) Meer durchscheinen, das noch nicht erkundet ist.
- Schiffe fahren um unentdeckte Inseln herum, obwohl dort scheinbar Meer ist. Die Wegfindung kennt das Land schon.

### Hafen, Lager, Anlegestellen
- Der Hafen ist 2×2 wie das alte Lager (wegen der Testkarten). Grösse, Kosten und Bewohnerzahl (10 Bauern) sind Platzhalter.
- Neu besiedelte Inseln haben zuerst nur die 10 Bauern des Hafens als Arbeitskräfte.
- Laden und Entladen geschieht sofort, eine Ladezeit gibt es nicht.

### Schiffe und Karte
- Mindestbestand gilt je Insel, nicht je Route. Eine Route kann keinen eigenen, höheren Mindestbestand haben.
- Mindestbestand stellt man nur im Hafen ein, nicht in Lagern oder in der Warenübersicht.
- Die Route eines Schiffs ist auf der Karte nicht eingezeichnet; nur der aktuelle Fahrweg des gewählten Schiffs.
- Mehrere Schiffe auf einer Route fahren unabhängig. Sie warten nicht aufeinander und verteilen sich nicht gleichmässig.
- Kann ein Schiff einen Halt nicht erreichen, hält die ganze Route an, auch für die anderen Schiffe.
- Im Routenfenster ist die Warenauswahl eine lange Liste mit allen Waren, auch solchen, die es noch nicht gibt.
- Schiffe sind doppelt so schnell (Boot 6, Handelsschiff 8 Kacheln/s). Quer über die Karte dauert es mit dem Boot noch etwa 1 Minute bei 1×. Ob das passt, zeigt erst das Probespielen.

### Bauleiste und Bedienung
- Die Kategorie «Werkstoffe» nähert sich der Grenze von 10 Gebäuden.
- Die Kategorie «Rohstoffe» ist mit Kupfermine, Zinkmine und Zementgrube voll (10 Gebäude). Weitere Rohstoffbetriebe brauchen eine neue Kategorie.
- Die Bauleiste hat jetzt 9 Kategorien und bricht in zwei Zeilen um. Kategorien ohne baubares Gebäude (z. B. «Fabriken» im Mittelalter) werden trotzdem angezeigt.
- Kopierte Häuser sind wieder Stufe 1. Das ist gewollt, sonst liesse sich der Aufstieg umgehen; trotzdem im Blick behalten.

### Warenverlauf
- Der Pfeil misst die tatsächliche Veränderung der letzten Minute. Einmalige Ereignisse (Bauen, Laden aufs Schiff) wirken eine Minute lang wie ein Dauertrend.
- Die Warenübersicht zeigt nicht, welche Betriebe wie viel beitragen (Summe Produktion gegen Verbrauch der Bewohner). Das Gebäudefenster zeigt die Leistung nur je Betrieb.
- «Jetzt» im Gebäudefenster ist eine Momentaufnahme: Wartet ein Betrieb kurz auf Eingangsware, steht dort 0, auch wenn er im Schnitt fast voll arbeitet.
- Zahlen erscheinen mit Punkt statt Komma (2.0 statt 2,0).
- Ist das Lager voll, zeigt der Pfeil «→», obwohl mehr hergestellt würde.

### Spielhilfe
- Der Text «Spielablauf» ist von Hand geschrieben (src/ui/helpPanel.js). Ändern sich Regeln, muss er nachgeführt werden. Ketten, Gebäude, Waren und Stufen kommen dagegen aus den Daten.
- Das Hilfefenster deckt einen grossen Teil der Karte ab.
- Die Legende zeigt die Hausfarben nur des ersten Zeitalters.
- Aus dem Gebäudefenster führt noch kein Knopf direkt zur passenden Kette in der Hilfe.

### Grafik
- Stufe-4- und Stufe-5-Häuser (Handwerker, Ingenieure) unterscheiden sich nur durch die Farbe.
- Gebäude sind farbige Rechtecke mit Buchstaben (siehe Abschnitt Grafik).

### Spielbalance
- Forschung auf 25 % verlangsamt (Schreibstube 1 Punkt alle 120 s). Jede Schreibstube zählt weiter voll; mit vielen Schreibstuben bleibt die Forschung schnell. Nicht durchgespielt.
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
