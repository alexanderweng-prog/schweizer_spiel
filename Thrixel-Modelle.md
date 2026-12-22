# Auftrag: 3D-Modelle mit Thrixel erzeugen

Für Claude Code auf dem Mac (dort ist Thrixel angemeldet). Die 3D-Ansicht läuft bereits mit einfachen Ersatzformen. Ziel ist, diese Schritt für Schritt durch Thrixel-Modelle zu ersetzen. Am Spielcode ändert sich dabei nichts.

## Ablauf

1. Guthaben mit `thrixel_account_status` und Preise mit `thrixel_pricing` lesen. Dem Nutzer nennen, wie weit das Guthaben in der Liste unten reicht. **Ohne ausdrückliches Ja des Nutzers nichts kaufen und keine Käufe vorschlagen.**
2. Zuerst nur **ein** Modell erzeugen (Bauernhaus), einbauen und dem Nutzer im Spiel zeigen. Erst nach seinem Ja weitermachen, denn dieses Modell gibt den Stil für alle vor.
3. Danach die Liste von oben nach unten. Das Bauernhaus dient als Stilvorlage.
4. Datei nach `assets/thrixel/` legen und in `data/models.json` unter `files` eintragen:

```json
"files": {
  "house/tier1": { "file": "assets/thrixel/house_tier1.glb" },
  "mill": { "file": "assets/thrixel/mill.glb", "yaw": 90, "scale": 1.1 }
}
```

5. `npm test` prüft, dass jede eingetragene Datei existiert. Fehlt eine Datei im Browser, zeigt das Spiel weiter die Ersatzform.

## Vorgaben

- Stil: Low-Poly, freundliche matte Farben, europäisch, 14. bis 16. Jahrhundert, keine Schrift, kein Boden und keine Umgebung am Modell.
- Weg: «Architect» (Low-Poly). Er passt zum Stil und ist laut Thrixel-Skill der günstigste.
- Vorderseite mit Tür nach +z, y nach oben. Steht ein Haus falsch, `yaw` in Grad anpassen.
- Höchstens etwa 3000 Dreiecke je Gebäude (`thrixel_reduce_triangles`) und möglichst wenige Einzelteile, weil Häuser hundertfach vorkommen. Texturen höchstens 512 Pixel.
- Unkomprimiertes .glb. Draco, Meshopt und KTX2 sind im Lader nicht eingerichtet.
- Grundfläche einhalten (Breite × Tiefe in Kacheln). Das Spiel passt die Grösse selbst ein.

## Reihenfolge

| Nr. | Schlüssel | Modell | Grundfläche |
|---|---|---|---|
| 1 | `house/tier1` | Bauernhaus: Holz, Strohdach, kleiner Garten | 2×2 |
| 2 | `house/tier2` | Bürgerhaus: Fachwerk, rotes Ziegeldach | 2×2 |
| 3 | `harbor` | Hafen: Lagerhaus mit Kran | 2×2 |
| 4 | `warehouse` | Lager: Holzhalle mit Kisten | 2×2 |
| 5 | `woodcutter` | Holzfällerhütte mit Baumstämmen | 2×2 |
| 6 | `fisher` | Fischerhütte mit Netzen | 2×2 |
| 7 | `distillery` | Brennerei mit Kupferkessel und Fässern | 2×3 |
| 8 | `mill` | Windmühle | 2×2 |
| 9 | `church` | Dorfkirche mit spitzem Turm | 2×3 |
| 10 | `house/tier3` | Arbeiterhaus: zwei Stockwerke | 2×2 |
| 11 | `house/tier4` | Handwerkerhaus: Dachgauben | 2×2 |
| 12 | `sawmill`, `brickworks`, `bakery`, `brewery`, `smithy` | je ein eigenes Modell | siehe data/buildings.json |

Felder, Gruben, Wege, Gelände und Bäume bleiben Code. Bei der Mühle drehen sich die Flügel nur in der Ersatzform. Soll das auch beim Modell gehen, braucht es eine kleine Erweiterung in `src/render3d/models.js`; vorher nachfragen.
