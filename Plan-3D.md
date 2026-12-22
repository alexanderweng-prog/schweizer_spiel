# Plan: Darstellung in 3D (Low-Poly, Three.js)

Stand 22.12.2026: **Etappe A umgesetzt** (Gelände, Gebäude als Ersatzformen, Kamera, Licht, dazu einfache Schiffe und Karren); wartet auf die Rückmeldung des Nutzers.

Entscheide des Nutzers: Modelle von **Thrixel** statt Quaternius/Kenney (Auftrag in `Thrixel-Modelle.md`), 2D bleibt vorerst umschaltbar. Von Claude nach den Vorschlägen unten umgesetzt, vom Nutzer noch nicht bestätigt: Ersatzformen (Frage 2), Geländehöhe nur in der Darstellung (Frage 3), Drehen mit mittlerer Maustaste sowie `,` und `.`, in 45°- statt 90°-Schritten (Frage 5). Offen bleibt Frage 4 (Träger, Etappe B). Der Rest ist der ursprüngliche Vorschlag; massgebend ist CLAUDE.md.

## Auftrag des Nutzers (Kurzfassung)

- Darstellung von 2D auf 3D im Low-Poly-Stil umstellen, Spiellogik unverändert, Tests bleiben grün.
- Three.js im Browser, später weiter mit Electron verpackbar.
- Kamera schräg von oben wie Anno: Mausrad zoomt, Maus verschiebt, Drehen in Schritten oder mit gedrückter mittlerer Maustaste. Maus und Tastatur zuerst, Touch ist Bonus.
- Einheitlicher Low-Poly-Stil, freundliche Farben, weiches Licht, einfache Schatten, kein Fotorealismus.
- Zuordnung Gebäudetyp → Modell und Figurentyp → Modell und Animationen als JSON-Daten.
- Instancing für gleiche Modelle, jedes Modell nur einmal laden.
- Assets (alle CC0): Quaternius (Häuser, Figuren, Schiffe, Felder, Bäume, Natur), Kenney Fantasy Town Kit. glTF (.glb) bevorzugt, nur wenn nötig umwandeln. Modelle in `assets/`, je Paket eine Lizenznotiz (Name, Quelle, CC0).
- Vorgehen: Etappe A Gelände, Gebäude, Kamera, Licht (danach schaut der Nutzer). Etappe B Figuren mit Animation, danach Schiffe. Etappe C erst nach Rückmeldung: Hausgrafik je Zeitalter, Feinschliff Licht und Schatten.
- Für die Darstellung reicht ein Test, dass alle Modelle der Zuordnung als Datei existieren.

## Heutige Darstellung

- `src/render/mapRenderer.js` zeichnet jedes Bild neu auf ein 2D-Canvas: Gelände, Vorkommen, Gebäude, Wege, Karren, Schiffe, Nebel, Marker, Bauvorschau.
- Formen aus `sprites.js`, `buildingShapes.js`, `factoryShapes.js`: Canvas-Befehle, keine Bilddateien.
- 1 Kachel = 1 Welteinheit. Seekarte 360×360, Inseln ca. 80×80; die Schweiz liegt rechts daneben im selben Koordinatenraum.
- Gelände hat keine Höhe, nur die Typen sea, lake, coast, plains, hill, mountain.
- 53 Gebäudetypen. Grundflächen: 1×1, 2×2, 2×3, 3×3. Position ist die linke obere Ecke. Drehen tauscht w und h.
- Häuser sind je Stufe und Zeitalter eingefärbt.
- `src/core/camera.js`: Kamera mit Mitte und Pixel je Kachel.
- `src/input/controls.js` rechnet mit `screenToWorld`.
- `main.js` ruft nur `renderer.draw(game, camera, ui)`, die Logik in `src/core` kennt keine Grafik.

## Offene Fragen an den Nutzer

1. **Modelle beschaffen.** Siehe unten.
2. **Fehlende Modelle.**
   - Für etwa 20 Typen gibt es kaum passende Modelle, z. B. Glashütte, Messinghütte, Glühbirnenfabrik, Minen, Alp, Käserei.
   - Vorschlag: im Code erzeugte Low-Poly-Ersatzformen nach Kategorie (Kasten, Dach, Schornstein in der Typfarbe). In der Zuordnung steht dann kein Modell.
3. **Geländehöhe.**
   - Vorschlag: reine Darstellungshöhe je Geländetyp (`height` in `data/terrain.json`), kantig.
   - Regeln und Bauen bleiben flach. Gebäude stehen auf ihrer Kachelhöhe.
4. **Träger (Etappe B).** Die Logik kennt nur Karren auf Wegen. Sollen Figuren die Karren ziehen, oder tragen Figuren zu Fuss statt Karren?
5. **Kamera drehen.**
   - Q/E und R sind schon belegt.
   - Vorschlag: mittlere Maustaste ziehen dreht frei; `,` und `.` drehen in 90°-Schritten.
6. **2D behalten.**
   - Vorschlag: bis nach Etappe C umschaltbar (Taste oder `?2d`) zum Vergleich und als Rückfallweg.
   - Danach löschen.

## Vorschlag Umbau

**Three.js**
- Fest im Projekt unter `vendor/three/`: `three.module.min.js`, `GLTFLoader`, `SkeletonUtils`.
- Eingebunden per Importmap in `index.html`, mit Version und MIT-Lizenz.
- Kein Build-Schritt, keine Abhängigkeit für `npm test`. Läuft so auch in Electron.

**Neue Dateien in `src/render3d/`:**

| Datei | Aufgabe |
|---|---|
| `scene.js` | Renderer, Licht (Himmelslicht + Sonne mit Schatten, folgt der Kamera), gleiche Schnittstelle `resize()` / `draw(game, camera, ui)` |
| `cameraRig.js` | Kamera schräg von oben aus `{x, y, zoom, yaw}`; Kachel unter der Maus per Strahl |
| `terrain.js` | ein Gelände-Mesh je Gebiet mit Punktfarben; Meer; Nebel als Textur |
| `models.js` | glTF einmal laden, Instancing-Vorlagen erzeugen |
| `instances.js` | ein InstancedMesh je Modellteil (Häuser, Bäume, Felder, Wege) |
| `fallbackShapes.js` | Ersatzformen nach Kategorie |
| `overlays.js` | Auswahl, Bauvorschau, Reichweiten, Statusmarker |
| `transports.js` | Schiffe, Karren, später Figuren |

**Neue Daten `data/models.json`:**

```json
{
  "buildings": { "fisher": { "model": "assets/…/Fisher.glb", "scale": 1, "yaw": 0, "offset": [0, 0, 0] },
                 "house":  { "byTier": { "farmer": "…", "citizen": "…" } } },
  "resources": { "forest": { "models": ["…/Tree1.glb", "…/Tree2.glb"], "perTile": 2 } },
  "transports": { "boat": { "model": "…" } },
  "figures": { "carrier": { "model": "…", "animations": { "walk": "Walk", "idle": "Idle" } } }
}
```

- Neue Gebäude und Zeitalter (`byEra`) brauchen nur einen neuen Eintrag.

**Was sich im bestehenden Code ändert**
- `controls.js` bekommt die Umrechnung Maus → Kachel vom Renderer und lernt das Drehen.
- `core/camera.js` bekommt den Winkel `yaw` (bleibt reine Mathematik).
- `main.js` wählt den Renderer.
- Der Rest von `src/core` bleibt unverändert.

**Massstab**
- 1 Kachel = 1 Three-Einheit.
- Modelle werden beim Laden über ihre Ausdehnung auf die Grundfläche des Typs eingepasst (ca. 90 %).
- Feinkorrektur mit `scale`, `yaw`, `offset`; Quaternius und Kenney nutzen verschiedene Einheiten.

**Leistung**
- Instancing für gleiche Modelle; ein Gelände-Mesh je Gebiet.
- Tausende Bäume sind mit Instancing kein Problem.
- Animierte Figuren lassen sich nicht einfach instanzieren. Jede Figur ist ein eigenes Objekt; etwa 100–200 laufen flüssig. Weiter weg nur den Karren zeigen.

**Tests**
- Logiktests bleiben unberührt.
- Neu: Test, dass jede Datei aus `data/models.json` existiert.

## Modelle: Stand der Prüfung

Die Formate stehen auf den Paketseiten von quaternius.com, geprüft am 18.12.2026. Kenney nennt auf seiner Seite nur CC0 und 160 Assets, das Format steht dort nicht.

| Paket (Name auf quaternius.com) | glTF dabei? | Bezug |
|---|---|---|
| Medieval Village Pack (packs/medievalvillage.html) | nein (FBX, OBJ, Blend) | Google Drive |
| Medieval Village MegaKit | ja | itch.io |
| Ships Pack (packs/ships.html) | nein | Google Drive |
| Ultimate Crops Pack | nein | Google Drive |
| Ultimate Nature Pack | nein | Google Drive |
| Stylized Nature MegaKit | ja | itch.io |
| Ultimate Animated Character Pack | nein | Google Drive |
| Universal Base Characters | ja | itch.io |
| Kenney Fantasy Town Kit | unbekannt | kenney.nl (Download per Skript) |

- **Namen.** Nicht gefunden unter diesen Namen: «LowPoly Crops Pack», «Textured Trees», «Low Poly Nature Pack», «Animated Characters Pack», «Animated Human Low Poly». Die Tabelle nennt die nächstliegenden Pakete.
- **Inhalt.** Unbekannt, z. B. ob es Trage-Animationen gibt und ob das MegaKit fertige Häuser enthält oder nur Bauteile.
- **Umwandeln.** FBX → .glb kann ich mit FBX2glTF (von GitHub) selbst machen.

**Bitte an den Nutzer**
- Pakete herunterladen, entpacken und unverändert nach `assets/_incoming/<Paketname>/` im Branch `claude/amazing-ritchie-yowrri` hochladen.
  - Im GitHub-Web geht das mit «Add file → Upload files»: höchstens 100 Dateien und 25 MB je Datei pro Durchgang.
  - Am besten nur die glTF- oder FBX-Ordner, ohne Blend.
- Danach kommen nur die genutzten Dateien nach `assets/<paket>/`, je mit `LICENSE.md`. Der Eingangsordner wird gelöscht.

**Alternative:** Google-Drive-Pakete selbst holen, wenn drive.google.com und drive.usercontent.google.com freigeschaltet werden. Unsicher, ob das ohne Anmeldung geht. Für itch.io und Kenney bleibt es beim Herunterladen von Hand.

**Umgebung:** Die Cloud-Umgebung «schweizer_spiel» erlaubt quaternius.com, opengameart.org, kenney.nl, www.kenney.nl, poly.pizza und itch.io.

Bis die Modelle da sind, lassen sich Kamera, Gelände, Licht und Ersatzformen schon bauen. Etappe A ist dann mit einfachen Häusern spielbar.
