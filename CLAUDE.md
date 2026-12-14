# CLAUDE.md

Zu Beginn jeder Sitzung zuerst `Spielkonzept.md` vollständig lesen. Es ist die verbindliche Grundlage für dieses Projekt (Aufbauspiel im Stil von Anno 1800, Browser/JavaScript, später Electron).

## Wichtigste Regeln (Details in Spielkonzept.md)

- Architekturregeln in Abschnitt 3 einhalten: Spieldaten (Waren, Gebäude, Stufen, Regionen, Forschung, Ereignisse) als JSON-Daten, nicht im Code. Allgemeine Begriffe verwenden: Gebiet, Verbindung, Transportmittel.
- Spiellogik und Darstellung trennen. Die Logik läuft ohne Grafik und hat Tests.
- Schlanker, verständlicher Code. Keine schweren Frameworks ohne Grund.
- Kleine, saubere Commits.
- Etappenplan in Abschnitt 11 der Reihe nach. Jede Etappe ist für sich spielbar.
- Historische Fakten und Jahreszahlen nie aus dem Gedächtnis ergänzen. Offene Punkte (Abschnitt 13) nicht eigenmächtig entscheiden, sondern nachfragen.
- Bei Unklarheiten nachfragen statt raten.
- Kommunikation mit dem Nutzer auf Deutsch, ohne Floskeln.
