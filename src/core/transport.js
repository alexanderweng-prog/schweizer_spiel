// Transportmittel (vorerst Schiffe): fahren, Nebel lichten, Inseln entdecken.
import { fleetSpeed } from './squadron.js';
import { findPath, nearestPassable } from './pathfinding.js';
import { distanceToRect } from './footprint.js';
import { tileKey } from './network.js';
import { speedFactor } from './events.js';
import { revealTerritory, updateFog } from './fog.js';
import { isSeaMap, mapAt, mapById, worldExtent } from './world.js';

const PASSABLE_TERRAIN = { ship: ['sea'] };

// Gelände ändert sich nicht: einmal je Welt und Art eine Maske der befahrbaren Kacheln (1 Byte je Kachel) anlegen,
// statt bei jedem Schritt der Wegsuche das Gebiet zu suchen (das machte lange Schiffswege langsam).
const MASKS = new WeakMap();
function maskFor(game, kind) {
  let masks = MASKS.get(game.world);
  if (!masks) MASKS.set(game.world, (masks = {}));
  if (!masks[kind]) {
    const { width, height } = worldExtent(game.world);
    const allowed = PASSABLE_TERRAIN[kind];
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (allowed.includes(game.tileAt(x, y)?.terrain)) mask[y * width + x] = 1;
    masks[kind] = { mask, width, height };
  }
  return masks[kind];
}

export function passableFor(game, kind) {
  const { mask, width, height } = maskFor(game, kind);
  // Bauten im Meer (Geschützbatterie) versperren den Weg; geteilte Belegung, gilt auch für Konkurrenten.
  return (x, y) => x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1 && !game.occupancy.has(tileKey(x, y));
}

const typeOf = (game, t) => game.data.transportById[t.type];
const tileOf = (t) => ({ x: Math.floor(t.x), y: Math.floor(t.y) });

// Nächster freier Name aus data/shipNames.json; sind alle vergeben, mit Nummer («Möwe 2»).
export function shipName(game) {
  const names = game.data.shipNames || ['Schiff'];
  const used = new Set(game.transports.map((t) => t.name));
  for (let round = 1; ; round++) {
    const free = names.map((n) => (round === 1 ? n : `${n} ${round}`)).find((n) => !used.has(n));
    if (free) return free;
  }
}

// Umbenennen: leere Namen sind nicht erlaubt, höchstens 24 Zeichen.
export function renameTransport(transport, name) {
  const clean = String(name).trim().slice(0, 24);
  if (!clean) return { ok: false, reason: 'Der Name darf nicht leer sein' };
  transport.name = clean;
  return { ok: true };
}

// Neues Transportmittel auf der nächsten befahrbaren Kachel bei (x, y).
export function addTransport(game, typeId, x, y) {
  const type = game.data.transportById[typeId];
  const spot = nearestPassable(passableFor(game, type.kind), Math.floor(x), Math.floor(y));
  if (!spot) throw new Error(`Kein Platz für ${type.name}`);
  const transport = { id: game.nextId++, type: typeId, name: shipName(game), x: spot.x + 0.5, y: spot.y + 0.5, path: [], cargo: {} };
  game.transports.push(transport);
  return transport;
}

// Fahrbefehl zur Kachel (x, y). Liegt das Ziel an Land, fährt das Schiff an die nächste Wasserkachel.
export function sendTransport(game, transport, x, y) {
  if (isAway(transport)) return { ok: false, reason: 'Das Schiff ist nicht auf dieser Karte (zurück über die Weltkarte)' };
  const passable = passableFor(game, typeOf(game, transport).kind);
  const goal = nearestPassable(passable, x, y, 40);
  if (!goal) return { ok: false, reason: 'Dort kann das Schiff nicht hinfahren' };
  const here = mapAt(game.world, Math.floor(transport.x), Math.floor(transport.y));
  if (here !== mapAt(game.world, goal.x, goal.y)) return { ok: false, reason: 'Das Ziel liegt auf einer anderen Seekarte (Reise über den Kartenrand)' };
  const path = cachedPath(game, passable, typeOf(game, transport).kind, tileOf(transport), goal);
  if (!path) return { ok: false, reason: 'Kein Seeweg dorthin' };
  transport.path = path;
  return { ok: true };
}

// Seewege merken (nicht gespeichert): Routen und Patrouillen fahren immer wieder zwischen denselben Stellen, die
// Wegsuche auf der grossen Karte war bei vielen Schiffen teuer. Ein gemerkter Weg gilt nur, solange jede Kachel
// noch befahrbar ist (Geschützbatterien im Meer sperren Kacheln); Fehlschläge werden nicht gemerkt.
const PATHS = new WeakMap();
const PATHS_MAX = 4000;
function cachedPath(game, passable, kind, start, goal) {
  if (!PATHS.has(game.world)) PATHS.set(game.world, new Map());
  const memo = PATHS.get(game.world);
  const key = `${kind}:${start.x},${start.y}>${goal.x},${goal.y}`;
  const known = memo.get(key);
  if (known && known.every((p) => passable(p.x, p.y))) return known.map((p) => ({ ...p }));
  const { width, height } = worldExtent(game.world);
  const path = findPath(width, height, passable, start, goal);
  if (!path) return null;
  if (memo.size >= PATHS_MAX) memo.clear();
  memo.set(key, path.map((p) => ({ ...p })));
  return path;
}

// Unterwegs: auf einem Fahrweg oder auf einer Reise über den Kartenrand (src/core/voyage.js).
export const isMoving = (transport) => transport.path.length > 0 || !!transport.voyage;
// Nicht auf der Seekarte: an einem Ort ausserhalb der Karte oder auf der Reise dorthin bzw. zurück.
export const isAway = (transport) => !!(transport.away || transport.voyage);
// Schiffe, die gerade auf der Seekarte sind.
export const onSeaMap = (game) => game.transports.filter((t) => !isAway(t));

// Stehende Schiffe in Anlegeweite einer Fläche { x, y, w, h }.
export function shipsNear(game, area) {
  const range = game.data.rules.dockRange;
  return onSeaMap(game).filter(
    (t) => !isMoving(t) && distanceToRect(t.x - 0.5, t.y - 0.5, area.x, area.y, area.w, area.h) <= range,
  );
}

export function move(transport, distance) {
  let left = distance;
  while (left > 0 && transport.path.length) {
    const target = { x: transport.path[0].x + 0.5, y: transport.path[0].y + 0.5 };
    const dx = target.x - transport.x;
    const dy = target.y - transport.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= left) {
      transport.x = target.x;
      transport.y = target.y;
      transport.path.shift();
      left -= dist;
    } else {
      transport.x += (dx / dist) * left;
      transport.y += (dy / dist) * left;
      left = 0;
    }
  }
}

// Gebiete in Sichtweite eines Transportmittels werden entdeckt. Gibt die neu entdeckten zurück.
function discover(game) {
  const found = [];
  for (const territory of game.world.territories) {
    if (game.discovered.includes(territory.id)) continue;
    // Nur Gebiete auf Seekarten; Tore erst nach ihrer Forschung (Täler öffnen sich über ihr Tor).
    if (territory.offMap || (territory.map && game.world.maps && !isSeaMap(mapById(game.world, territory.map)))) continue;
    if (territory.unlock && !game.researched.includes(territory.unlock.research)) continue;
    const seen = onSeaMap(game).some(
      (t) => distanceToRect(t.x, t.y, territory.x, territory.y, territory.width, territory.height) <= typeOf(game, t).sight,
    );
    if (seen) {
      game.discovered.push(territory.id);
      revealTerritory(game, territory);
      found.push(territory);
    }
  }
  return found;
}

// Tempo eines Transportmittels. Mit `fuel` (Dampfschiff) nur volle Fahrt, solange Brennstoff da ist:
// t.steam = verbleibende Sekunden aus der zuletzt verfeuerten Einheit; sonst `fuel.withoutSpeed` (nur Segel).
export function speedOf(game, t) {
  const type = typeOf(game, t);
  if (!type.fuel) return type.speed;
  return (t.steam || 0) > 0 || (t.cargo[type.fuel.good] || 0) >= 1 ? type.speed : type.fuel.withoutSpeed;
}

// Brennstoff nur während der Fahrt verbrauchen: eine Einheit aus der Ladung reicht `secondsPerUnit` Sekunden.
function burnFuel(game, t, dt) {
  const fuel = typeOf(game, t).fuel;
  if (!fuel || !t.path.length) return;
  if ((t.steam || 0) <= 0 && (t.cargo[fuel.good] || 0) >= 1) {
    t.cargo[fuel.good] -= 1;
    if (t.cargo[fuel.good] <= 0) delete t.cargo[fuel.good];
    t.steam = (t.steam || 0) + fuel.secondsPerUnit;
  }
  if (t.steam > 0) t.steam = Math.max(0, t.steam - dt);
}

export function updateTransports(game, dt) {
  for (const t of onSeaMap(game)) {
    const speed = fleetSpeed(game, t, speedOf);
    burnFuel(game, t, dt);
    move(t, speed * speedFactor(game, t) * dt);
  }
  updateFog(game);
  return discover(game);
}
