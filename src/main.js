// Einstieg: lädt die Daten und verbindet Spiellogik, Darstellung und Eingabe.
import { DATA_FILES, indexData } from './core/data.js';
import { buildingAt, canPlace, createGame } from './core/game.js';
import { createHost } from './sim/host.js';
import { previousTier, upgradeStatus } from './core/population.js';
import { deserialize, serialize } from './core/save.js';
import { clampToWorld } from './core/camera.js';
import { sizeOf } from './core/footprint.js';
import { blueprintCost, checkBlueprint, copyArea, rotateBlueprint } from './core/blueprint.js';
import { createMapRenderer } from './render/mapRenderer.js';
import { attachControls } from './input/controls.js';
import { createHud, formatCost } from './ui/hud.js';
import { watchLayout } from './ui/layout.js';
import { canDockAt, dockSpot, routeById } from './core/route.js';
import { readOrderForm } from './ui/routePanel.js';
import { homeTerritory, mapAt, mapById } from './core/world.js';
import { lockedText } from './core/progress.js';
import { defenseRadius } from './core/events.js';
import { isExplored, isVisible } from './core/fog.js';
import { enemyShips } from './core/war.js';
import { createHelpPanel, difficultyText } from './ui/helpPanel.js';
import { atMapEdge, destination, isAway } from './core/voyage.js';
import { chosenGoods } from './ui/statsPanel.js';
import { buildingOwner, ownerOf } from './core/rivals.js';
import { countResources } from './core/fairness.js';

const MESSAGE_SECONDS = 4;
const SAVE_KEY = 'aufbauspiel.spielstand';
const AUTOSAVE_SECONDS = 30;

const loadJson = async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} konnte nicht geladen werden`);
  return response.json();
};
const entries = await Promise.all(
  Object.entries(DATA_FILES).map(async ([key, path]) => [
    key,
    Array.isArray(path) ? await Promise.all(path.map((p) => loadJson(`data/${p}`))) : await loadJson(`data/${path}`),
  ]),
);
const rawData = Object.fromEntries(entries);
const data = indexData(rawData);

const canvas = document.getElementById('map');
const seedInput = document.getElementById('seed');
const info = document.getElementById('info');
const renderer = createMapRenderer(canvas, data);

let game = null;
let camera = { x: 0, y: 0, zoom: 16 };
let cameras = {}; // gemerkte Kamera je Karte (Seekarte, Schweiz)
const ui = {
  tool: null, rotated: false, blueprint: null, area: null, selected: null, selectedTransport: null, shipGroup: null, hover: null, preview: null,
  speed: 1, paused: false, message: null, territoryId: null, showResearch: false, showGoods: false,
  showRoutes: false, editRouteId: null, mapId: null, showOverview: false, overviewTerritoryId: null, showRivals: false, rivalFocus: null,
  showWorld: false, worldShipId: null,
  stats: { show: false, tab: 'goods', territoryId: null, goods: [] },
};
let dirty = true;

const randomSeed = () => Math.random().toString(36).slice(2, 8);

// Neues oder geladenes Spiel: Die Oberfläche erzeugt es selbst (für die Welt), die Simulation (Worker) ebenso aus `init`.
function setGame(next, init) {
  game = next;
  host.start(game, init);
  Object.assign(ui, {
    tool: null, blueprint: null, area: null, selected: null, selectedTransport: null, shipGroup: null, preview: null, editRouteId: null,
    territoryId: homeTerritory(game.world).id, mapId: game.world.regionId || 'home', lostShown: false,
  });
  cameras = {};
  seedInput.value = game.seed;
  difficultySelect.value = game.difficulty;
  try {
    history.replaceState(null, '', `?seed=${encodeURIComponent(game.seed)}`);
  } catch {
    // In eingebetteten Ansichten darf die Adresse nicht geändert werden.
  }
  centerOnStart();
}

const difficultySelect = document.getElementById('difficulty');
const newGame = (seed) => {
  const difficulty = difficultySelect.value || data.mode.difficulty;
  setGame(createGame(seed, data, difficulty), { kind: 'new', seed, difficulty });
};

function saveGame(quiet = false) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(serialize(game)));
    if (!quiet) showMessage('Spielstand gespeichert');
  } catch {
    if (!quiet) showMessage('Speichern im Browser nicht möglich – bitte «Export» verwenden');
  }
}

function readSave() {
  try {
    const stored = localStorage.getItem(SAVE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

// Ja/Nein-Frage im Spiel selbst (confirm() ist in manchen Umgebungen gesperrt).
function ask(text, yes, no) {
  const dialog = document.getElementById('ask');
  dialog.querySelector('p').textContent = text;
  dialog.querySelector('[value=yes]').textContent = yes;
  dialog.querySelector('[value=no]').textContent = no;
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

function loadSave(save) {
  try {
    setGame(deserialize(save, data), { kind: 'load', save });
    showMessage('Spielstand geladen');
    return true;
  } catch (error) {
    showMessage(`Laden nicht möglich: ${error.message}`);
    return false;
  }
}

function exportSave() {
  const blob = new Blob([JSON.stringify(serialize(game), null, 1)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `spielstand-${game.seed}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function importSave(file) {
  try {
    loadSave(JSON.parse(await file.text()));
  } catch {
    showMessage('Die Datei ist kein gültiger Spielstand');
  }
}

// Start: gespeicherten Stand fortsetzen, ausser die Adresse verlangt einen anderen Seed.
async function startup() {
  const requestedSeed = new URLSearchParams(location.search).get('seed');
  const save = readSave();
  const resume =
    save &&
    (!requestedSeed ||
      requestedSeed === save.seed ||
      !(await ask(
        `Neue Karte mit Seed «${requestedSeed}» beginnen? Dein gespeichertes Spiel (Seed «${save.seed}») wird dann beim nächsten Speichern überschrieben.`,
        'Neue Karte',
        'Gespeichertes Spiel fortsetzen',
      )));
  if (resume && loadSave(save)) return;
  newGame(requestedSeed || randomSeed());
}

// Angezeigte Karte (ohne Kartenliste, z. B. alte Testwelten: die ganze Welt).
const viewedMap = () => mapById(game.world, ui.mapId) || game.world;
const mapOf = (territory) => territory.map || game.world.regionId || 'home';
const VIEW_MARGIN = 12; // Kacheln Gebirge, die man auf einer Landkarte um die Täler herum sieht

// Bereich, in dem die Bildmitte liegen darf: Seekarte ganz, Landkarte nur um die entdeckten Täler.
function viewArea() {
  const map = viewedMap();
  if ((map.background || 'sea') === 'sea') return map;
  const valleys = game.world.territories.filter((t) => mapOf(t) === map.id && game.discovered.includes(t.id));
  if (!valleys.length) return map;
  const x0 = Math.max(map.x, Math.min(...valleys.map((t) => t.x)) - VIEW_MARGIN);
  const y0 = Math.max(map.y, Math.min(...valleys.map((t) => t.y)) - VIEW_MARGIN);
  const x1 = Math.min(map.x + map.width, Math.max(...valleys.map((t) => t.x + t.width)) + VIEW_MARGIN);
  const y1 = Math.min(map.y + map.height, Math.max(...valleys.map((t) => t.y + t.height)) + VIEW_MARGIN);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

// Mitte auf den ersten Hafen (bzw. Handelsposten) der angezeigten Karte.
function centerOnStart() {
  const onThisMap = (x, y) => mapAt(game.world, Math.floor(x), Math.floor(y))?.id === ui.mapId;
  const ship = !game.buildings.some((b) => data.buildingById[b.type].harbor && onThisMap(b.x, b.y)) &&
    game.transports.find((t) => !isAway(t) && onThisMap(t.x, t.y));
  if (ship) {
    // Noch kein Hafen auf dieser Karte (z. B. gerade in der Karibik angekommen): Mitte auf das Schiff.
    camera = clampToWorld({ ...camera, x: ship.x, y: ship.y }, viewArea());
    updateViewTerritory(true);
    dirty = true;
    return;
  }
  const warehouse =
    game.buildings.find((b) => data.buildingById[b.type].harbor && onThisMap(b.x, b.y)) ||
    game.buildings.find((b) => data.buildingById[b.type].warehouse);
  camera = { ...camera, x: warehouse.x + warehouse.w / 2, y: warehouse.y + warehouse.h / 2 };
  ui.territoryId = warehouse.territoryId;
  dirty = true;
}

// Karten mit mindestens einem entdeckten Gebiet oder einem eigenen Schiff darauf.
const reachedMaps = () =>
  (game.world.maps || []).filter(
    (m) =>
      game.world.territories.some((t) => mapOf(t) === m.id && game.discovered.includes(t.id)) ||
      game.transports.some((t) => !isAway(t) && mapAt(game.world, Math.floor(t.x), Math.floor(t.y))?.id === m.id),
  );

// Taste M: zur nächsten erreichten Karte wechseln; jede Karte behält ihre Kamera.
function switchMap() {
  const maps = reachedMaps();
  if (maps.length < 2) {
    const names = ['swiss_trade', 'caribbean_voyage'].map((id) => data.researchById[id]?.name).filter(Boolean);
    showMessage(`Noch keine zweite Karte erreicht${names.length ? ` (Forschung ${names.map((n) => `«${n}»`).join(' oder ')}, dann über den Kartenrand reisen)` : ''}`);
    return;
  }
  cameras[ui.mapId] = camera;
  const next = maps[(maps.findIndex((m) => m.id === ui.mapId) + 1) % maps.length];
  ui.mapId = next.id;
  Object.assign(ui, { selected: null, selectedTransport: null, tool: null, blueprint: null });
  if (cameras[next.id]) {
    camera = cameras[next.id];
    updateViewTerritory(true);
  } else centerOnStart();
  showMessage(`Karte: ${next.name} (M wechselt)`);
  updatePreview();
}

// Linke obere Ecke so wählen, dass die Grundfläche mittig unter der Maus liegt.
function placementAt(tile) {
  const { w, h } = ui.tool === 'blueprint' ? ui.blueprint : sizeOf(data.buildingById[ui.tool], ui.rotated);
  return { x: tile.x - Math.floor((w - 1) / 2), y: tile.y - Math.floor((h - 1) / 2), w, h };
}

async function confirmNewGame(seed) {
  if (game.buildings.length > 1 && !(await ask('Neue Karte beginnen? Der aktuelle Spielstand geht verloren.', 'Neue Karte', 'Abbrechen'))) return;
  newGame(seed);
}

function showMessage(text) {
  ui.message = { text, until: performance.now() + MESSAGE_SECONDS * 1000 };
}

function updatePreview() {
  const { tool, hover } = ui;
  if (!tool || !hover) {
    ui.preview = null;
  } else if (tool === 'copy') {
    const b = buildingAt(game, hover.x, hover.y);
    ui.preview = b ? { x: b.x, y: b.y, w: b.w, h: b.h, ok: true, reason: 'Klicken oder Rechteck ziehen zum Kopieren' } : null;
  } else if (tool === 'blueprint') {
    const area = placementAt(hover);
    const parts = checkBlueprint(game, ui.blueprint, area.x, area.y);
    const failed = parts.filter((p) => !p.ok);
    const cost = `Kosten gesamt: ${formatCost(data, blueprintCost(data, ui.blueprint))}`;
    const reason = failed.length
      ? `${failed.length} von ${parts.length} Gebäuden nicht baubar: ${failed[0].reason} · ${cost}`
      : `${parts.length} Gebäude bauen · ${cost} · R drehen · Rechtsklick beendet`;
    ui.preview = { parts, reason };
  } else if (tool === 'demolish') {
    const b = buildingAt(game, hover.x, hover.y);
    ui.preview = b ? { x: b.x, y: b.y, w: b.w, h: b.h, ok: true } : { ...hover, w: 1, h: 1, ok: false };
  } else {
    const area = placementAt(hover);
    const check = canPlace(game, tool, area.x, area.y, ui.rotated);
    ui.preview = { ...area, ok: check.ok, radius: data.buildingById[tool].nearResource?.radius, defense: defenseRadius(data, tool), type: tool, reason: check.reason, efficiency: check.efficiency };
  }
  dirty = true;
}

function selectTool(tool) {
  const type = data.buildingById[tool];
  if (type?.unlock && !game.unlocked.includes(tool)) {
    showMessage(`${type.name}: ${lockedText(game, type)}`);
    return;
  }
  if (tool === 'copy' && ui.tool === 'blueprint') tool = null;
  ui.tool = ui.tool === tool ? null : tool;
  ui.blueprint = null;
  ui.selected = null;
  updatePreview();
}

function actOnTile(tile) {
  if (ui.tool === 'demolish') {
    actOr('demolish', { x: tile.x, y: tile.y });
  } else if (ui.tool === 'blueprint') {
    const area = placementAt(tile);
    act('blueprint', { plan: ui.blueprint, x: area.x, y: area.y }).then((result) => {
      if (result.failed) showMessage(`${result.placed} gebaut, ${result.failed} nicht möglich: ${result.reason}`);
    });
  } else if (ui.tool) {
    const area = placementAt(tile);
    actOr('place', { type: ui.tool, x: area.x, y: area.y, rotated: ui.rotated });
  } else {
    ui.selectedTransport = transportAt(tile);
    ui.shipGroup = null;
    ui.selected = ui.selectedTransport ? null : buildingAt(game, tile.x, tile.y);
    const rivalShip = !ui.selectedTransport && rivalShipAt(tile);
    if (rivalShip) {
      showMessage(rivalShipText(rivalShip));
      ui.rivalFocus = { rivalId: rivalShip.rival.id, buildingId: null };
      ui.showRivals = true;
      ui.selected = null;
    }
    // Gebäude eines Konkurrenten: nur ansehen, nicht bedienen.
    const owner = ui.selected && buildingOwner(game, ui.selected);
    if (owner) {
      // Fenster «Konkurrenten» mit diesem Gebäude öffnen
      ui.rivalFocus = { rivalId: owner.id, buildingId: ui.selected.id };
      ui.showRivals = true;
      ui.selected = null;
    }
  }
  updatePreview();
}

// Rechteck zum Kopieren: zeigt die Auswahl, beim Loslassen wird daraus ein Bauplan.
// Ohne Werkzeug (Umschalt + Ziehen): wählt alle eigenen Schiffe im Rechteck.
function onArea(from, to, done) {
  const x = Math.min(from.x, to.x);
  const y = Math.min(from.y, to.y);
  ui.area = done ? null : { x, y, w: Math.abs(from.x - to.x) + 1, h: Math.abs(from.y - to.y) + 1 };
  if (done && ui.tool !== 'copy') {
    const inside = (t) => !isAway(t) && t.x >= x && t.x <= x + Math.abs(from.x - to.x) + 1 && t.y >= y && t.y <= y + Math.abs(from.y - to.y) + 1;
    const ships = game.transports.filter(inside);
    Object.assign(ui, { selected: null, selectedTransport: ships.length === 1 ? ships[0] : null, shipGroup: ships.length > 1 ? ships.map((t) => t.id) : null });
    if (!ships.length) showMessage('Keine eigenen Schiffe im Rahmen');
    dirty = true;
    return;
  }
  if (done) {
    const plan = copyArea(game, from, to);
    if (plan) Object.assign(ui, { tool: 'blueprint', blueprint: plan });
    else showMessage('Hier stehen keine Gebäude zum Kopieren');
  }
  updatePreview();
}

// Transportmittel unter dem Mauszeiger (Klick auf die Kachel oder direkt daneben).
// Sichtbares Piratenschiff nahe einer Kachel.
// Im Krieg zählen auch die Schiffe des Gegners (src/core/war.js): Rechtsklick eines Kriegsschiffs greift sie an.
function pirateAt(tile) {
  return enemyShips(game).find((p) => isExplored(game, p.x, p.y) && Math.hypot(p.x - (tile.x + 0.5), p.y - (tile.y + 0.5)) < 1.5) || null;
}

// Schiff eines Konkurrenten unter der Maus (nur in erkundeten Gebieten): { rival, ship } oder null.
function rivalShipAt(tile) {
  if ((viewedMap().background || 'sea') !== 'sea') return null;
  for (const rival of game.rivals || []) {
    for (const ship of rival.transports) {
      if (isExplored(game, ship.x, ship.y) && Math.hypot(ship.x - (tile.x + 0.5), ship.y - (tile.y + 0.5)) < 1.2) return { rival, ship };
    }
  }
  return null;
}

function rivalShipText({ rival, ship }) {
  const cargo = Object.entries(ship.cargo).map(([g, n]) => `${Math.floor(n)} ${data.goodById[g].name}`).join(', ');
  return `${ship.guard ? 'Kriegsschiff ' : ''}${ship.name} von ${rival.name}${ship.guard ? (ship.guard.targetId != null ? ', jagt einen Piraten' : ', bewacht den Hafen') : cargo ? `, geladen: ${cargo}` : ship.path.length ? ', leer unterwegs' : ', liegt im Hafen'}`;
}

function transportAt(tile) {
  let best = null;
  let bestDistance = 1.2;
  if ((viewedMap().background || 'sea') !== 'sea') return null;
  for (const t of game.transports) {
    if (isAway(t)) continue; // nicht auf der Seekarte
    const d = Math.hypot(t.x - (tile.x + 0.5), t.y - (tile.y + 0.5));
    if (d < bestDistance) [best, bestDistance] = [t, d];
  }
  return best;
}

// Rechtsklick: Mit gewähltem Schiff ist das ein Fahrbefehl, sonst Abbrechen.
// Auf einer eigenen Insel fährt das Schiff zum nächsten Hafen oder zur nächsten Anlegestelle, sonst zum Händler.
function onRightClick(tile) {
  if (ui.shipGroup && !ui.tool && tile) return groupRightClick(tile);
  const t = ui.selectedTransport;
  if (!t || ui.tool || !tile) return cancel();
  if (isAway(t)) return showMessage(`${t.name} ist nicht auf der Seekarte. Zurück geht es im Schiffsfenster oder über die Weltkarte (K).`);
  // Klick neben die Seekarte: Ziel an den Rand legen, so fährt das Schiff an den Kartenrand.
  const map = viewedMap();
  if ((map.background || 'sea') !== 'sea') return showMessage('Schiffe fahren nur auf Seekarten (M wechselt die Karte)');
  if (map.id && mapAt(game.world, Math.floor(t.x), Math.floor(t.y))?.id !== map.id) {
    return showMessage(`${t.name} ist auf einer anderen Seekarte. Zwischen Seekarten reist man über den Kartenrand (Weltkarte, K).`);
  }
  const [mx, my] = [map.x || 0, map.y || 0];
  tile = { x: Math.min(mx + map.width - 1, Math.max(mx, tile.x)), y: Math.min(my + map.height - 1, Math.max(my, tile.y)) };
  if (t.routeId != null) {
    showMessage(`${t.name} fährt nicht mehr auf ${routeById(game, t.routeId).name}`);
    act('assignRoute', { id: t.id, routeId: null });
  }
  // Patrouillenpunkte setzen (Modus aus dem Schiffsfenster)
  if (ui.patrolShipId === t.id) {
    act('patrolPoint', { id: t.id, x: tile.x, y: tile.y }).then((added) => showMessage(added.ok ? `${t.name}: Patrouillenpunkt ${added.count} gesetzt` : added.reason));
    return;
  }
  // Kriegsschiff: Rechtsklick auf ein eigenes Schiff gibt Begleitschutz.
  const own = data.transportById[t.type].weapon && transportAt(tile);
  if (own && own !== t) {
    act('escort', { id: t.id, targetId: own.id }).then((escort) => showMessage(escort.ok ? `${t.name} begleitet ${own.name}` : escort.reason));
    return;
  }
  // Kriegsschiff: Rechtsklick auf ein Piratenschiff verfolgt es.
  const pirate = data.transportById[t.type].weapon && pirateAt(tile);
  if (pirate) {
    const fleet = t.fleetId != null ? fleetName(t) : null;
    act('chase', { id: t.id, enemyId: pirate.id }).then((chase) =>
      showMessage(chase.ok ? `${fleet ? `${fleet} (${chase.count} Kriegsschiffe)` : t.name} verfolgt ${pirate.name}` : chase.reason));
    return;
  }
  // Nur ein Klick auf Land einer Insel führt zu deren Hafen bzw. Anlegestelle. Meerkacheln im Inselrechteck
  // (rund um die Küste) sind ein gewöhnliches Fahrziel: das Schiff fährt genau dorthin.
  const clicked = game.tileAt(tile.x, tile.y);
  const territory = clicked?.terrain !== 'sea' ? clicked?.territory : null;
  const target = (territory && canDockAt(game, territory.id) && dockSpot(game, territory.id, 'ship', t)) || tile;
  actOr('send', { id: t.id, x: target.x, y: target.y });
}

const fleetName = (t) => game.fleets.find((f) => f.id === t.fleetId)?.name || 'Flotte';
const groupShips = () => game.transports.filter((t) => ui.shipGroup?.includes(t.id));

// Rechtsklick mit mehreren gewählten Schiffen: alle fahren hin; auf ein Piratenschiff greifen alle Kriegsschiffe an.
function groupRightClick(tile) {
  const map = viewedMap();
  const ships = groupShips().filter((t) => !isAway(t) && (!map.id || mapAt(game.world, Math.floor(t.x), Math.floor(t.y))?.id === map.id));
  if (!ships.length) return showMessage('Keines der gewählten Schiffe ist auf dieser Seekarte');
  const pirate = pirateAt(tile);
  if (pirate) {
    act('chaseGroup', { ids: ships.map((t) => t.id), enemyId: pirate.id }).then((r) =>
      showMessage(!r.ok ? r.reason : r.count ? `${r.count} Kriegsschiffe verfolgen ${pirate.name}` : 'Keine Kriegsschiffe gewählt'));
  } else {
    const clicked = game.tileAt(tile.x, tile.y);
    const territory = clicked?.terrain !== 'sea' ? clicked?.territory : null;
    const target = (territory && canDockAt(game, territory.id) && dockSpot(game, territory.id, 'ship', ships[0])) || tile;
    actOr('sendGroup', { ids: ships.map((t) => t.id), x: target.x, y: target.y });
  }
}

function cancel() {
  ui.area = null;
  if (ui.patrolShipId != null) {
    ui.patrolShipId = null;
    return;
  }
  if (ui.tool === 'blueprint') ui.tool = 'copy';
  else if (ui.tool) ui.tool = null;
  else {
    ui.selected = ui.selectedTransport = null;
    ui.shipGroup = null;
  }
  updatePreview();
}

// Gebiet unter der Bildmitte; zeigt dessen Vorrat an, wenn es eines mit eigenem Lager ist.
// Nach einem Kartenwechsel (force) fällt die Anzeige auf ein besiedeltes Gebiet dieser Karte zurück.
function updateViewTerritory(force = false) {
  const settled = (id) => game.buildings.some((b) => b.territoryId === id && data.buildingById[b.type].warehouse);
  const tile = game.tileAt(Math.floor(camera.x), Math.floor(camera.y));
  const id = tile?.territory?.id;
  if (id && settled(id)) ui.territoryId = id;
  else if (force || mapOf(game.world.territories.find((t) => t.id === ui.territoryId)) !== ui.mapId) {
    const fallback = game.world.territories.find((t) => mapOf(t) === ui.mapId && settled(t.id));
    if (fallback) ui.territoryId = fallback.id;
  }
}

function hoverText() {
  if (ui.message && performance.now() < ui.message.until) return ui.message.text;
  if (ui.preview?.reason) return ui.preview.reason;
  if (ui.preview?.efficiency !== undefined && ui.preview.efficiency < 1) {
    return `Rohstoffe in Reichweite: ${Math.round(ui.preview.efficiency * 100)} %`;
  }
  const tile = ui.hover && game.tileAt(ui.hover.x, ui.hover.y);
  if (!tile) return '';
  if (!isVisible(game, ui.hover.x, ui.hover.y)) return 'Unerforscht';
  let text = data.terrainById[tile.terrain].name;
  const res = data.resourceById[tile.resource];
  if (res) text += ` · ${res.name}`;
  const b = buildingAt(game, ui.hover.x, ui.hover.y);
  if (b) text += ` · ${data.buildingById[b.type].name}`;
  const owner = tile.territory && ownerOf(game, tile.territory);
  if (tile.territory) text = `${tile.territory.name}${owner ? ` (${owner.name})` : ''} · ${text}`;
  const ship = transportAt(ui.hover);
  if (ship) text += ` · ${ship.name} (${data.transportById[ship.type].name})`;
  const rivalShip = !ship && rivalShipAt(ui.hover);
  if (rivalShip) text += ` · ${rivalShipText(rivalShip)}`;
  return text;
}

// Kleine Markierungen auf Gebäuden: fehlende Verbindung, Stillstand, Aufstieg möglich.
function markers() {
  const result = new Map();
  const hit = new Map(game.events.filter((ev) => ev.buildingId).map((ev) => [ev.buildingId, ev.type]));
  for (const b of game.buildings) {
    const type = data.buildingById[b.type];
    if (type.road) continue;
    if (data.eventById[hit.get(b.id)]?.color) result.set(b, hit.get(b.id));
    else if (b.paused) result.set(b, 'paused');
    else if (!b.connected && (!type.warehouse || b.site)) result.set(b, 'notConnected');
    else if (b.site) continue;
    else if (['noInputs', 'storageFull', 'noWorkers'].includes(b.status)) result.set(b, 'idle');
    else if (b.tier && upgradeStatus(game, b).ok) result.set(b, 'ready');
  }
  // Ereignisse mit Farbe (Brand, wilde Tiere, Randale, Seuche) bei den Konkurrenten
  for (const rival of game.rivals || []) {
    for (const ev of rival.events) {
      const b = data.eventById[ev.type]?.color && rival.buildings.find((x) => x.id === ev.buildingId);
      if (b) result.set(b, ev.type);
    }
  }
  return result;
}

function shipAction(t, action, button) {
  const { good } = button.dataset;
  const amount = Number(button.dataset.amount);
  const id = t.id;
  const field = (selector) => button.parentElement.querySelector(selector).value;
  const territoryName = (territoryId) => game.world.territories.find((x) => x.id === territoryId)?.name;
  if (action === 'settle') {
    act('settle', { id }).then((result) => {
      if (result.ok) showMessage(`Hafen auf ${territoryName(result.territoryId)} gebaut. Jetzt Waren entladen und weiterbauen.`);
      else showMessage(result.reason);
    });
  } else if (action === 'load' || action === 'unload') actOr(action, { id, good, amount, useStore: button.dataset.store === '1' });
  else if (action === 'rename') actOr('rename', { id, name: field('.ship-name') });
  else if (action === 'assign-route') {
    const value = field('.ship-route');
    actOr('assignRoute', { id, routeId: value === '' ? null : Number(value) });
  } else if (action === 'world') {
    Object.assign(ui, { showWorld: true, worldShipId: id });
  } else if (action === 'voyage-home') {
    voyage(t, null).then((result) => result.ok || showMessage(result.reason));
  } else if (action === 'autoSupply') {
    const on = !t.autoSupply;
    act('autoSupply', { id, on }).then(() => showMessage(`${t.name}: Selbstversorgung ${on ? 'an' : 'aus'}`));
  } else if (action === 'to-shipyard') {
    act('toShipyard', { id }).then((result) => {
      if (!result.ok) return showMessage(result.reason);
      ui.patrolShipId = null;
      showMessage(`${t.name} fährt zur Werft`);
    });
  } else if (action === 'land') {
    act('land', { id }).then((result) => showMessage(result.ok ? `${result.landed} Soldaten landen auf ${territoryName(result.territoryId)}` : result.reason));
  } else if (action === 'escort-stop') {
    act('escortStop', { id });
  } else if (action === 'patrol-pick') {
    ui.patrolShipId = ui.patrolShipId === id ? null : id;
    if (ui.patrolShipId) showMessage('Rechtsklick aufs Meer setzt Patrouillenpunkte. «Fertig» oder Esc beendet.');
  } else if (action === 'patrol-stop') {
    act('patrolStop', { id });
    ui.patrolShipId = null;
  } else if (action === 'open-routes') {
    ui.showRoutes = true;
    ui.editRouteId = t.routeId ?? ui.editRouteId;
  } else if (action === 'fleet-new') {
    act('fleetNew', { ids: [id] }).then((result) =>
      showMessage(result.ok ? `${result.name} gebildet. Weitere Schiffe treten im Schiffsfenster bei oder per Umschalt + Rahmen.` : result.reason));
  } else if (action === 'fleet-join') {
    actOr('fleetJoin', { id, fleetId: Number(field('.ship-fleet')) });
  } else if (action === 'fleet-leave') {
    act('fleetLeave', { id });
  } else if (action === 'fleet-dissolve') {
    act('fleetDissolve', { fleetId: t.fleetId });
  } else if (action === 'fleet-rename') {
    actOr('fleetRename', { fleetId: t.fleetId, name: field('.fleet-name') });
  } else if (action === 'fleet-select') {
    Object.assign(ui, { shipGroup: game.transports.filter((m) => m.fleetId === t.fleetId).map((m) => m.id), selectedTransport: null });
  }
}

// Knöpfe im Fenster für mehrere gewählte Schiffe.
function groupAction(action, button) {
  const ships = groupShips();
  if (action === 'group-fleet') {
    act('fleetNew', { ids: ships.map((t) => t.id) }).then((result) => {
      if (!result.ok) return showMessage(result.reason);
      showMessage(`${result.name} gebildet (${ships.length} Schiffe). Rechtsklick gibt allen denselben Befehl.`);
      Object.assign(ui, { shipGroup: null, selectedTransport: ships[0] });
    });
  } else if (action === 'group-pick') {
    const t = game.transports.find((x) => x.id === Number(button.dataset.ship));
    Object.assign(ui, { shipGroup: null, selectedTransport: t || null });
  }
}

// Reise über den Kartenrand von Hand: nimmt das Schiff aus seiner Route (Befehl `voyage`, src/core/commands.js).
function voyage(t, to) {
  return act('voyage', { id: t.id, to }).then((result) => {
    if (result.leftRoute) showMessage(`${t.name} fährt nicht mehr auf ${result.leftRoute}`);
    return result;
  });
}

// Fenster «Statistik»: Reiter, Insel, Waren im Liniendiagramm.
function statsAction(action, value) {
  const s = ui.stats;
  if (action === 'toggle') Object.assign(s, { show: !s.show, territoryId: null });
  else if (action === 'tab') s.tab = value;
  else if (action === 'territory') Object.assign(s, { territoryId: value, goods: [] });
  else if (action === 'add' && value) {
    const territoryId = s.territoryId || ui.territoryId;
    s.goods = [...chosenGoods(game, territoryId, s.goods), value];
  } else if (action === 'remove') {
    const territoryId = s.territoryId || ui.territoryId;
    const left = chosenGoods(game, territoryId, s.goods).filter((id) => id !== value);
    s.goods = left.length ? left : [];
  }
}

// Fenster «Weltkarte»: Ziel wählen, Schiff wählen, schliessen.
function worldAction(action, value) {
  if (action === 'close') Object.assign(ui, { showWorld: false, worldShipId: null });
  else if (action === 'toggle') Object.assign(ui, { showWorld: !ui.showWorld, worldShipId: ui.showWorld ? null : ui.selectedTransport?.id ?? null });
  else if (action === 'ship') {
    const t = game.transports.find((x) => x.id === value);
    if (!t) return;
    Object.assign(ui, { selectedTransport: t, selected: null, worldShipId: t.id });
    if (!isAway(t)) focusShip(t);
  } else if (action === 'go') {
    const t = game.transports.find((x) => x.id === ui.worldShipId);
    if (!t) return;
    voyage(t, value || null).then((result) => {
      if (!result.ok) return showMessage(result.reason);
      const target = destination(game, value || null);
      const where = !value ? 'aufs Meer der Heimat' : target.sea ? `in die ${target.name}` : `zum ${target.name}`;
      showMessage(`${t.name} reist ${where} (${Math.ceil(result.left)} s)`);
      Object.assign(ui, { showWorld: false, worldShipId: null });
    });
  }
  dirty = true;
}

// Kamera auf ein Schiff (wechselt auf seine Seekarte).
function focusShip(t) {
  const sea = mapAt(game.world, Math.floor(t.x), Math.floor(t.y)) || (game.world.maps || [])[0];
  if (sea && sea.id !== ui.mapId) {
    cameras[ui.mapId] = camera;
    ui.mapId = sea.id;
  }
  camera = clampToWorld({ ...camera, x: t.x, y: t.y }, viewArea());
  updateViewTerritory(true);
}

// Fährt ein Schiff (von Hand gesteuert, nicht auf einer Route) an den Kartenrand, fragt das Spiel nach einer Reise.
const edgeAsked = new Set();
function checkMapEdge() {
  for (const t of game.transports) {
    const atEdge = t.routeId == null && !isAway(t) && t.path.length === 0 && atMapEdge(game, t);
    if (!atEdge) {
      edgeAsked.delete(t.id);
      continue;
    }
    if (edgeAsked.has(t.id) || document.getElementById('ask').open) continue;
    edgeAsked.add(t.id);
    ask(`${t.name} hat den Rand der Karte erreicht. In eine andere Region fahren?`, 'Weltkarte öffnen', 'Hierbleiben').then((yes) => {
      if (yes) Object.assign(ui, { showWorld: true, worldShipId: t.id, selectedTransport: t, selected: null });
    });
    return;
  }
}

// Knöpfe im Fenster «Handelsrouten».
function routeAction(action, button) {
  const route = routeById(game, ui.editRouteId);
  const { good, stop, ship } = button.dataset;
  const field = (selector) => button.parentElement.querySelector(selector).value;
  dirty = true;
  if (action === 'close') return (ui.showRoutes = false);
  if (action === 'new') return act('routeNew').then((result) => (ui.editRouteId = result.id));
  if (action === 'edit') {
    const id = Number(button.dataset.route);
    return (ui.editRouteId = ui.editRouteId === id ? null : id);
  }
  if (!route) return;
  const routeId = route.id;
  if (action === 'rename') actOr('routeRename', { routeId, name: field('.route-name') });
  else if (action === 'add-stop') actOr('routeAddStop', { routeId, territoryId: field('.stop-territory') });
  else if (action === 'remove-stop') act('routeRemoveStop', { routeId, index: Number(stop) });
  else if (action === 'move-up' || action === 'move-down') actOr('routeMove', { routeId, index: Number(stop), dir: action === 'move-up' ? -1 : 1 });
  else if (action === 'remove-order') act('routeOrder', { routeId, index: Number(stop), good, order: null });
  else if (action === 'add-order') {
    const form = readOrderForm(button);
    act('routeOrder', { routeId, index: form.stopIndex, good: form.good, order: form.order });
  } else if (action === 'assign') actOr('assignRoute', { id: Number(field('.assign-ship')), routeId });
  else if (action === 'unassign') act('assignRoute', { id: Number(ship), routeId: null });
  else if (action === 'toggle') actOr('routeActive', { routeId, active: !route.active });
  else if (action === 'delete') {
    act('routeDelete', { routeId });
    ui.editRouteId = null;
  }
}

// Kamera auf ein Gebäude setzen (auch auf der anderen Karte) und es auswählen.
function focusBuilding(b) {
  const map = mapAt(game.world, b.x, b.y);
  if (map && map.id !== ui.mapId) {
    cameras[ui.mapId] = camera;
    ui.mapId = map.id;
  }
  camera = clampToWorld({ ...camera, x: b.x + b.w / 2, y: b.y + b.h / 2 }, viewArea());
  Object.assign(ui, { selected: b, selectedTransport: null, tool: null, blueprint: null });
  updateViewTerritory(true);
  updatePreview();
  dirty = true;
}

// Fenster «Gebäude»: ein- und ausblenden, Insel wählen, Gebäude mit Problem anzeigen.
function overviewAction(action, value) {
  if (action === 'toggle') {
    ui.showOverview = !ui.showOverview;
    ui.overviewTerritoryId = null; // beim Öffnen die angezeigte Insel
  } else if (action === 'territory') ui.overviewTerritoryId = value;
  else if (action === 'show') {
    // Mehrmals klicken: der Reihe nach durch alle Gebäude mit Problem.
    const at = value.indexOf(ui.selected?.id);
    const id = value[(at + 1) % value.length];
    const b = game.buildings.find((x) => x.id === id);
    if (b) focusBuilding(b);
  }
}

watchLayout();
const hud = createHud(data, {
  onToggleRoutes: () => {
    ui.showRoutes = !ui.showRoutes;
  },
  onRouteAction: routeAction,
  onOverview: overviewAction,
  onWorld: worldAction,
  onStats: statsAction,
  onRivals: (action = 'toggle', id = null, kind = null) => {
    if (action === 'toggle') ui.showRivals = !ui.showRivals;
    else if (action === 'treaty' || action === 'cancel') {
      const rival = game.rivals.find((r) => r.id === id);
      act(action === 'treaty' ? 'treaty' : 'cancelTreaty', { rivalId: id, kind }).then((result) => {
        if (!result.ok) return showMessage(result.reason);
        showMessage(action === 'treaty' ? `${TREATY_NAME[kind]} mit ${rival.name} geschlossen` : `Vertrag mit ${rival.name} gekündigt (Ansehen sinkt)`);
      });
    } else if (action === 'war' || action === 'peace') {
      const rival = game.rivals.find((r) => r.id === id);
      if (action === 'war') {
        ask(`${rival.name} den Krieg erklären? Alle Verträge enden, es gibt keinen Handel mehr, und ihre Kriegsschiffe greifen deine Schiffe an.`, 'Krieg erklären', 'Abbrechen').then((yes) => {
          if (yes) act('war', { rivalId: id }).then((result) => showMessage(result.ok ? `Krieg mit ${rival.name}!` : result.reason));
        });
        return;
      }
      act('peace', { rivalId: id }).then((result) => showMessage(result.ok ? `Frieden mit ${rival.name} geschlossen` : result.reason));
    }
    else if (action === 'show') {
      // Zum Hafen des Konkurrenten auf einer entdeckten Insel springen (der Reihe nach).
      const rival = game.rivals.find((r) => r.id === id);
      const harbors = rival.buildings.filter((b) => data.buildingById[b.type].harbor && game.discovered.includes(b.territoryId));
      const at = harbors.findIndex((b) => b.id === ui.rivalFocus?.buildingId);
      const b = harbors[(at + 1) % harbors.length];
      if (!b) return;
      focusBuilding(b);
      ui.selected = null;
      ui.rivalFocus = { rivalId: rival.id, buildingId: b.id };
    }
  },
  onSelectTool: selectTool,
  onToggleGoods: () => {
    ui.showGoods = !ui.showGoods;
  },
  onToggleResearch: () => {
    ui.showResearch = !ui.showResearch;
  },
  onResearch: (id) => {
    act('research', { id }).then((result) => {
      if (!result.ok) return showMessage(result.reason);
      const parts = [`Erforscht: ${data.researchById[id].name}`];
      if (result.unlocked?.length) parts.push(`neu baubar: ${result.unlocked.join(', ')}`);
      if (result.era) parts.push(`neues Zeitalter: ${result.era}`);
      showMessage(parts.join(' · '));
    });
  },
  onSpeed: (speed) => {
    ui.paused = speed === 0;
    if (speed > 0) ui.speed = speed;
  },
  onAction: (action, button) => {
    const b = ui.selected;
    if (ui.shipGroup && action !== 'close') groupAction(action, button);
    else if (ui.selectedTransport && action !== 'close') shipAction(ui.selectedTransport, action, button);
    else if (action === 'order') {
      const transport = button.dataset.transport;
      act('order', { id: b.id, transport }).then((result) => {
        if (!result.ok) showMessage(result.reason);
        else if (result.queued) showMessage(`In die Warteliste: ${data.transportById[transport].name}`);
      });
    } else if (action === 'cancelOrder') {
      actOr('cancelOrder', { id: b.id, index: Number(button.dataset.index) });
    } else if (action === 'pause') {
      actOr('pause', { id: b.id, paused: !b.paused });
    } else if (action === 'upgrade') {
      actOr('upgrade', { id: b.id });
    } else if (action === 'chain') {
      if (!help.showChain(data.buildingById[b.type].name)) showMessage('Keine Kette mit diesem Gebäude gefunden');
    } else if (action === 'levelUp') {
      act('levelUp', { id: b.id }).then((result) => showMessage(result.ok ? `Ausgebaut zu ${result.level}` : result.reason));
    } else if (action === 'downgrade') {
      const name = previousTier(game, b)?.name;
      ask(`Haus zu ${name} zurückbauen? Das Baumaterial des Aufstiegs gibt es nicht zurück.`, 'Zurückbauen', 'Abbrechen').then((yes) => {
        if (yes) act('downgrade', { id: b.id }).then((result) => showMessage(result.ok ? `Zurückgebaut zu ${name}` : result.reason));
      });
    } else if (action === 'demolish') {
      act('demolish', { x: b.x, y: b.y }).then((result) => {
        if (result.ok) ui.selected = null;
        else showMessage(result.reason);
      });
    } else if (action === 'set-reserve') {
      const form = button.parentElement;
      act('reserve', { territoryId: b.territoryId, good: form.querySelector('.reserve-good').value, amount: form.querySelector('.reserve-amount').value });
    } else if (action === 'remove-reserve') {
      act('reserve', { territoryId: b.territoryId, good: button.dataset.good, amount: 0 });
    } else if (action === 'close') {
      ui.selected = ui.selectedTransport = null;
      ui.shipGroup = null;
    }
    dirty = true;
  },
});

attachControls(canvas, {
  getCamera: () => camera,
  setCamera: (next) => {
    camera = clampToWorld(next, viewArea());
    dirty = true;
  },
  canPaint: () => ui.tool === 'road' || ui.tool === 'demolish',
  canSelectArea: (e) => ui.tool === 'copy' || (!ui.tool && e.shiftKey), // Umschalt + Ziehen: Schiffe wählen
  onTile: actOnTile,
  onArea,
  onRightClick,
  onCancel: cancel,
  onHover: (tile) => {
    ui.hover = tile;
    updatePreview();
  },
  onKey: (key) => {
    const tool = hud.toolForKey(key);
    if (tool) selectTool(tool);
    else if (key === 'p') ui.paused = !ui.paused;
    else if (key === 't') ui.showResearch = !ui.showResearch;
    else if (key === 'g') ui.showGoods = !ui.showGoods;
    else if (key === 'u') ui.showRoutes = !ui.showRoutes;
    else if (key === 'b') overviewAction('toggle');
    else if (key === 'k') worldAction('toggle');
    else if (key === 'l') statsAction('toggle');
    else if (key === 'o') ui.showRivals = !ui.showRivals;
    else if (key === 'q') hud.cycleCategory(-1);
    else if (key === 'e') hud.cycleCategory(1);
    else if (key === 'r' && ui.tool === 'blueprint') {
      ui.blueprint = rotateBlueprint(data, ui.blueprint);
      updatePreview();
    } else if (key === 'r') {
      ui.rotated = !ui.rotated;
      updatePreview();
    }
    else if (key === 'h') centerOnStart();
    else if (key === 'm') switchMap();
    else if (key === 'i') help.toggle();
    else if (key === 'n') confirmNewGame(randomSeed());
    else if (key === 'f') saveGame();
  },
});

document.getElementById('load').addEventListener('click', () => confirmNewGame(seedInput.value.trim() || randomSeed()));
seedInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') confirmNewGame(seedInput.value.trim() || randomSeed());
});
document.getElementById('random').addEventListener('click', () => confirmNewGame(randomSeed()));
document.getElementById('save').addEventListener('click', () => saveGame());
document.getElementById('export').addEventListener('click', exportSave);
document.getElementById('import-file').addEventListener('change', (e) => {
  if (e.target.files[0]) importSave(e.target.files[0]);
  e.target.value = '';
});
document.addEventListener('visibilitychange', () => {
  if (!game) return;
  if (document.visibilityState === 'hidden') saveGame(true);
});
setInterval(() => game && saveGame(true), AUTOSAVE_SECONDS * 1000);
window.addEventListener('resize', () => {
  renderer.resize();
  dirty = true;
});

// Befehle an die Simulation (src/core/commands.js); das Ergebnis kommt als Promise, die Änderung mit dem nächsten Zustand.
const act = (name, args) =>
  host.command(name, args).then((result) => {
    dirty = true;
    return result;
  });
// Wie act, meldet aber einen Fehlschlag.
const actOr = (name, args) =>
  act(name, args).then((result) => {
    if (!result.ok) showMessage(result.reason);
    return result;
  });

// Nach einem neuen Zustand sind die Objekte neu: Auswahl über die Kennung wiederfinden.
function reselect() {
  if (ui.selected && !game.buildings.includes(ui.selected)) ui.selected = game.buildings.find((b) => b.id === ui.selected.id) || null;
  if (ui.selectedTransport && !game.transports.includes(ui.selectedTransport)) {
    ui.selectedTransport = game.transports.find((t) => t.id === ui.selectedTransport.id) || null;
  }
  if (ui.shipGroup) {
    const ids = ui.shipGroup.filter((id) => game.transports.some((t) => t.id === id));
    ui.shipGroup = ids.length ? ids : null;
  }
}

// Neuer Zustand aus der Simulation mit den Meldungen seit dem letzten.
function onState(next, { available, unlocked, discovered, built, events, arrived, naval, rivals }) {
  game = next;
  reselect();
  for (const news of rivals) {
    const text = rivalText(news);
    if (text) showMessage(text);
  }
  // Mehrere Meldungen im selben Schritt (z. B. versenkt und Treibgut aufgenommen) zusammen zeigen.
  const navalTexts = naval.map(navalText).filter(Boolean);
  if (navalTexts.length) showMessage(navalTexts.join(' · '));
  for (const { transport, to } of arrived) {
    edgeAsked.add(transport.id); // angekommen am Rand: erst wieder fragen, wenn es den Rand verlassen hat
    const target = destination(game, to);
    const where = !to ? 'zurück auf dem Meer der Heimat' : target.sea ? `in der ${target.name} (M wechselt die Karte)` : `am ${target.name}`;
    showMessage(`${transport.name} ist ${where} angekommen`);
  }
  for (const report of events) {
    const text = eventText(report);
    if (text) showMessage(text);
  }
  if (unlocked.length) showMessage(`Freigeschaltet: ${unlocked.map((t) => t.name).join(', ')}`);
  if (available.length) showMessage(`Neue Forschung möglich: ${available.map((r) => r.name).join(', ')} (T)`);
  if (discovered.length) {
    const elsewhere = discovered.some((t) => mapOf(t) !== ui.mapId);
    showMessage(`Neues Gebiet entdeckt: ${discovered.map((t) => t.name).join(', ')}${elsewhere ? ' · Taste M wechselt die Karte' : ''}`);
  }
  if (built.length) showMessage(`Fertig gebaut: ${built.map((t) => data.transportById[t.type].name).join(', ')}`);
  // Letzte Insel verloren (src/core/conquest.js): Spiel anhalten.
  if (game.lost && !ui.lostShown) {
    ui.lostShown = true;
    ui.paused = true;
    showMessage('Du hast deine letzte Insel verloren. Das Spiel ist verloren. Lade einen Spielstand oder starte eine neue Karte.');
  }
  dirty = true;
}

// Tempo und Pause an die Simulation; im Hintergrund (Tab nicht sichtbar) hält sie an wie bisher.
let sentSpeed = null;
function syncSpeed() {
  const paused = ui.paused || document.visibilityState === 'hidden';
  const key = `${ui.speed}/${paused}`;
  if (key === sentSpeed) return;
  sentSpeed = key;
  host.setSpeed(ui.speed, paused);
}
document.addEventListener('visibilitychange', syncSpeed);

// Bildschleife: Die Simulation läuft im Worker (src/sim/); gezeichnet wird nur bei Änderungen.
let lastHud = 0;
function frame(now) {
  syncSpeed();
  host.tick(now); // nur ohne Worker: Simulation hier rechnen
  if (dirty) {
    reselect();
    if (ui.tool) updatePreview();
    renderer.draw(game, camera, { ...ui, map: viewedMap(), markers: markers() });
    dirty = false;
  }
  if (now - lastHud > 200) {
    updateViewTerritory();
    checkMapEdge();
    hud.update(game, ui);
    info.textContent = hoverText();
    lastHud = now;
  }
  requestAnimationFrame(frame);
}

// Meldung zu Konkurrenten (Besiedlung, Ansehen).
const TREATY_NAME = { trade: 'Handelsvertrag', alliance: 'Bündnis' };

function rivalText({ kind, rival, territory, building, treaty }) {
  if (kind === 'treatyEnded') return `${TREATY_NAME[treaty]} mit ${rival.name} beendet: Das Ansehen ist zu tief`;
  if (kind === 'warDeclared') return `${rival.name} erklärt dir den Krieg! Seine Kriegsschiffe greifen deine Schiffe an. Frieden im Fenster «Konkurrenten» (Taste O).`;
  if (kind === 'hostile') return `${rival.name} ist dir feindlich gesinnt: kein Handel, und er schnappt dir Inseln weg`;
  if (kind === 'peace') return `${rival.name} ist dir nicht mehr feindlich gesinnt`;
  if (kind === 'started') return `${rival.name} hat sich auf ${game.discovered.includes(territory.id) ? territory.name : 'einer Insel'} niedergelassen und wird dein Konkurrent`;
  if (kind === 'burned') return `Bei ${rival.name} auf ${territory.name} ist ${data.buildingById[building.type].name} abgebrannt`;
  const where = game.discovered.includes(territory.id) ? territory.name : 'eine noch unbekannte Insel';
  if (kind === 'settled') {
    // Wettlauf um Inseln: seltene Vorkommen nennen, wenn der Spieler die Insel kennt.
    const rare = Object.keys(data.rivals.settle.rare || {}).filter((id) => countResources(territory)[id]);
    const with_ = game.discovered.includes(territory.id) && rare.length ? ` (mit ${rare.map((id) => data.resourceById[id]?.name || id).join(', ')})` : '';
    return `${rival.name} hat ${where} besiedelt${with_}`;
  }
  if (kind === 'reputation') return `${rival.name} sieht deine neue Insel ${territory.name} nicht gern (Ansehen sinkt)`;
  return null;
}

// Meldung zu Piraten und Seegefechten.
function navalText({ kind, transport, pirate, goods, to, partly, route, rival, building, byPlayer, territory }) {
  if (kind === 'coastFire') return `${data.buildingById[building.type].name} beschiesst ${pirate.name}`;
  // Krieg Schritt 2 (src/core/siege.js)
  const place = building && game.world.territories.find((t) => t.id === building.territoryId)?.name;
  if (kind === 'buildingAttacked') return `${data.buildingById[building.type].name} auf ${place} wird${rival ? ` von ${rival.name}` : ''} beschossen!`;
  if (kind === 'buildingWrecked') return `${data.buildingById[building.type].name} auf ${place} ist beschädigt und steht still, bis es repariert ist`;
  if (kind === 'buildingRepaired') return `${data.buildingById[building.type].name} auf ${place} ist repariert`;
  // Krieg Schritt 3 (src/core/conquest.js)
  if (kind === 'islandConquered') return `${territory.name} erobert! Gebäude, Bewohner und Vorrat gehören jetzt dir.`;
  if (kind === 'islandLost') return `${rival.name} hat ${territory.name} erobert!`;
  if (kind === 'landingFailed') return `Deine Landung auf ${territory.name} ist gescheitert`;
  if (kind === 'landingRepelled') return `Landung von ${rival.name} auf ${territory.name} abgewehrt`;
  if (kind === 'rivalDefeated') return `${rival.name} hat seine letzte Insel verloren und scheidet aus`;
  if (kind === 'gameLost') return 'Du hast deine letzte Insel verloren. Das Spiel ist verloren.';
  if (kind === 'rivalBuildingWrecked') return `${data.buildingById[building.type].name} von ${rival.name} auf ${place} beschädigt`;
  if (kind === 'rivalHelped') return `${rival.name} dankt dir für die Hilfe gegen die Piraten (Ansehen steigt)`;
  if (kind === 'rivalSunk' && byPlayer) return `${transport.name} von ${rival.name} versenkt! Die Ladung treibt im Meer.`;
  if (kind === 'rivalSunk') return isExplored(game, transport.x, transport.y) ? `Piraten haben ${transport.name} von ${rival.name} versenkt. Die Ladung treibt im Meer.` : null;
  if (kind === 'supplying') return `${transport.name} fährt ${to === 'repair' ? 'zur Reparatur an die Werft' : 'zum Tanken'}`;
  if (kind === 'supplied') return partly ? `${transport.name} fährt weiter, ist aber nicht ganz versorgt (keine Werft oder keine Kohle im Lager)` : `${transport.name} ist versorgt und fährt weiter`;
  if (kind === 'sighted') return `${pirate.name} gesichtet (von ${transport.name})! Kriegsschiffe schützen, im Hafen sind Schiffe sicher.`;
  if (kind === 'left') return `${pirate.name} ist abgezogen`;
  if (kind === 'engaging') return `${transport.name} (Patrouille) greift ${pirate.name} an`;
  if (kind === 'attacked') return rival ? `${transport.name} wird von ${pirate.name} (${rival.name}) angegriffen!` : `${transport.name} wird von Piraten angegriffen!`;
  if (kind === 'sunk') return `${transport.name} ist gesunken. Die Ladung treibt im Meer.${route ? ` Das Schiff ist aus der Route «${route.name}» genommen.` : ''}`;
  if (kind === 'pirateSunk') return `${pirate.name} versenkt! Die Beute treibt im Meer.`;
  if (kind === 'collected') return `${transport.name} hat Treibgut aufgenommen: ${Object.entries(goods).map(([id, n]) => `${n} ${data.goodById[id].name}`).join(', ')}`;
  return null;
}

// Meldung zu einem Ereignis (Beginn, Abwehr, Ende, Zerstörung).
function eventText({ kind, event, building }) {
  const def = data.eventById[event.type];
  const where = building
    ? data.buildingById[building.type].name
    : game.world.territories.find((t) => t.id === event.territoryId).name;
  if (kind === 'prevented') return `${def.name} bei ${where} abgewehrt`;
  const guard = def.defense && data.buildingById[[].concat(def.defense.building)[0]].name;
  if (kind === 'responding') return `${guard} greift ein: ${def.name} bei ${where} wird ${def.defendedWord || 'abgewehrt'}`;
  if (kind === 'destroyed') return `${where} ist abgebrannt`;
  if (kind === 'spread') return def.destroys ? `${def.name} greift auf ${where} über! Ohne ${guard} in ${def.duration} s zerstört` : `${def.name} greift auf ${where} über${guard ? ` (hilft: ${guard})` : ''}`;
  if (kind === 'ended' && def.steal) return null;
  if (kind === 'ended') return event.defended ? `${def.name} bei ${where} ${def.defendedWord || 'abgewehrt'}` : `${def.name} (${where}) ist vorbei`;
  if (event.died) return `${def.name} in ${where}: ${event.died} Bewohner gestorben, die Kranken arbeiten ${def.duration} s nicht. Hilft: ${guard}`;
  if (def.start?.wellbeingBelow !== undefined) return `${def.name} bei ${where}: schlechtes Wohlbefinden. ${def.duration} s keine Arbeit und keine Steuern. Hilft: ${guard}`;
  if (def.destroys && !event.defended) return `${def.name}: ${where} brennt! Ohne Feuerwache in ${def.duration} s zerstört`;
  if (def.steal) return event.stolen ? `${def.name} bei ${where}: ${event.stolen.amount} ${data.goodById[event.stolen.good].name} gestohlen. Eine ${data.buildingById[[].concat(def.defense.building)[0]].name} in der Nähe verhindert das.` : `${def.name} bei ${where}: nichts zu holen`;
  return `${def.name}: ${where} (${def.duration} s)`;
}

document.getElementById('server-hint').remove();
difficultySelect.innerHTML = data.difficulties.map((d) => `<option value="${d.id}" title="${difficultyText(d)}">${d.name}</option>`).join('');
difficultySelect.value = data.mode.difficulty;
difficultySelect.addEventListener('change', () => {
  const id = difficultySelect.value;
  act('difficulty', { id }).then(() => showMessage(`Schwierigkeit: ${data.difficultyById[id].name}`));
});
const help = createHelpPanel(data, document.getElementById('legend-panel'));
renderer.resize();
const host = await createHost(rawData, {
  onState,
  onError: (text) => showMessage(`Fehler in der Simulation: ${text}`),
  local: new URLSearchParams(location.search).get('worker') === '0',
});
await startup();
if (host.mode === 'local' && new URLSearchParams(location.search).get('worker') !== '0') {
  showMessage('Die Simulation läuft ohne Web Worker (hier nicht verfügbar): Bei grossen Spielständen kann es ruckeln');
}
requestAnimationFrame(frame);
