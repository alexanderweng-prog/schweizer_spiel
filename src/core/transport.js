// Transportmittel (vorerst Schiffe): fahren, Nebel lichten, Inseln entdecken.
import { findPath, nearestPassable } from './pathfinding.js';
import { distanceToRect } from './footprint.js';
import { speedFactor } from './events.js';
import { revealTerritory, updateFog } from './fog.js';

const PASSABLE_TERRAIN = { ship: ['sea'] };

export function passableFor(game, kind) {
  const allowed = PASSABLE_TERRAIN[kind];
  return (x, y) => allowed.includes(game.tileAt(x, y)?.terrain);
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
  const spot = nearestPassable(passableFor(game, type.kind), x, y);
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
  const path = findPath(game.world.width, game.world.height, passable, tileOf(transport), goal);
  if (!path) return { ok: false, reason: 'Kein Seeweg dorthin' };
  transport.path = path;
  return { ok: true };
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

function move(transport, distance) {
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
    // Nur Gebiete der Seekarte; Tore erst nach ihrer Forschung (Täler öffnen sich über ihr Tor).
    if (territory.offMap || (territory.map && territory.map !== game.world.regionId)) continue;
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

export function updateTransports(game, dt) {
  for (const t of onSeaMap(game)) move(t, typeOf(game, t).speed * speedFactor(game, t) * dt);
  updateFog(game);
  return discover(game);
}
