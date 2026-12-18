// Reisen über den Kartenrand. Ziele sind Orte ausserhalb der Karte (Gebiete mit `offMap`, z. B. das Rheintor)
// und weitere Seekarten (z. B. die Karibik). Die Seekarte der Heimat heisst hier `null`.
// Ein Schiff fährt an den Rand seiner Seekarte und reist von dort ab (Reisezeit `travelTime` von Start und Ziel).
// An einem Ort liegt es an (transport.away = Ort), unterwegs ist transport.voyage = { from, to, left }.
// Auf einer Seekarte kommt es an der Stelle an, an der es diese Karte zuletzt verlassen hat
// (transport.exits[Karte]), beim ersten Mal an der Einfahrt der Karte (Rand `entry`).
import { nearestPassable } from './pathfinding.js';
import { isAway, passableFor } from './transport.js';
import { mapAt, seaMaps } from './world.js';

export { isAway };
export const offMapPlaces = (game) => game.world.territories.filter((t) => t.offMap);
const placeById = (game, id) => game.world.territories.find((t) => t.id === id && t.offMap) || null;
const homeId = (game) => game.world.regionId || 'home';

// Weitere Seekarten neben der Heimat (Reiseziele).
export const otherSeas = (game) => seaMaps(game.world).filter((m) => m.id !== homeId(game));
const seaById = (game, id) => otherSeas(game).find((m) => m.id === id) || null;

// Reiseziel zu einer Kennung: Ort, weitere Seekarte oder (null) die Heimat.
export function destination(game, id) {
  if (!id) return { id: null, name: seaMaps(game.world)[0]?.name || 'Seekarte', travelTime: 0, sea: true };
  const place = placeById(game, id);
  if (place) return place;
  const sea = seaById(game, id);
  return sea && { ...sea, sea: true };
}

// Seekarte, auf der das Schiff gerade fährt (null = Heimat; undefined = nicht auf einer Seekarte).
export function seaOf(game, transport) {
  if (isAway(transport)) return undefined;
  const map = mapAt(game.world, Math.floor(transport.x), Math.floor(transport.y));
  return !map || map.id === homeId(game) ? null : map.id;
}

// Wo ist das Schiff? Ort, Seekarte oder null (Heimat). Auf der Reise: das Ziel.
export const locationOf = (game, transport) => (transport.voyage ? transport.voyage.to : transport.away || seaOf(game, transport));

// Ist das Ziel wählbar? Gesperrt bis zu seiner Forschung.
export function placeStatus(game, place) {
  const research = place?.unlock?.research;
  if (research && !game.researched.includes(research)) {
    return { ok: false, reason: `Braucht Forschung «${game.data.researchById[research].name}»` };
  }
  return { ok: true };
}

// Grenzen der Karte, auf der das Schiff liegt.
const boundsOf = (game, transport) =>
  mapAt(game.world, Math.floor(transport.x), Math.floor(transport.y)) || { x: 0, y: 0, width: game.world.width, height: game.world.height };

// Liegt das Schiff am Rand seiner Seekarte (höchstens `mapEdge` Kacheln entfernt)?
export function atMapEdge(game, transport) {
  if (isAway(transport)) return false;
  const m = boundsOf(game, transport);
  const distance = Math.min(transport.x - m.x, transport.y - m.y, m.x + m.width - transport.x, m.y + m.height - transport.y);
  return distance <= game.data.rules.mapEdge + 0.5;
}

// Befahrbare Kachel nahe einem Randpunkt, nicht weiter als `mapEdge` vom Rand der Karte m.
function spotNearEdge(game, m, candidates, kind = 'ship') {
  const edge = game.data.rules.mapEdge;
  const passable = passableFor(game, kind);
  for (const c of candidates) {
    const spot = nearestPassable(passable, c.x, c.y, 20);
    if (!spot || mapAt(game.world, spot.x, spot.y) !== m) continue;
    const d = Math.min(spot.x - m.x, spot.y - m.y, m.x + m.width - 1 - spot.x, m.y + m.height - 1 - spot.y);
    if (d <= edge) return spot;
  }
  return null;
}

// Nächste befahrbare Kachel am Kartenrand, von der Position des Schiffs aus.
export function edgeSpot(game, transport, kind = 'ship') {
  const m = boundsOf(game, transport);
  const [x0, y0, x1, y1] = [m.x, m.y, m.x + m.width - 1, m.y + m.height - 1];
  const x = Math.min(x1, Math.max(x0, Math.floor(transport.x)));
  const y = Math.min(y1, Math.max(y0, Math.floor(transport.y)));
  const candidates = [
    { x: x0, y },
    { x: x1, y },
    { x, y: y0 },
    { x, y: y1 },
  ].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  return spotNearEdge(game, m, candidates, kind);
}

// Einfahrt einer Seekarte: Mitte des Rands `entry`, sonst entlang dieses Rands.
const ENTRY_POINTS = {
  west: (m, f) => ({ x: m.x, y: Math.floor(m.y + m.height * f) }),
  east: (m, f) => ({ x: m.x + m.width - 1, y: Math.floor(m.y + m.height * f) }),
  north: (m, f) => ({ x: Math.floor(m.x + m.width * f), y: m.y }),
  south: (m, f) => ({ x: Math.floor(m.x + m.width * f), y: m.y + m.height - 1 }),
};
export function entrySpot(game, m) {
  const point = ENTRY_POINTS[m.entry] || ENTRY_POINTS.west;
  return spotNearEdge(game, m, [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9].map((f) => point(m, f)));
}

// Reisezeit zwischen zwei Zielen (null = Seekarte der Heimat).
export function travelTime(game, fromId, toId) {
  return [fromId, toId].reduce((sum, id) => sum + (destination(game, id)?.travelTime || 0), 0);
}

// Reise beginnen: von einer Seekarte (Schiff am Rand) zu einem Ort oder einer anderen Seekarte, von einem Ort weiter.
export function startVoyage(game, transport, toId) {
  const fail = (reason) => ({ ok: false, reason });
  if (transport.voyage) return fail('Das Schiff ist schon unterwegs');
  const from = transport.away || seaOf(game, transport) || null;
  if (from === (toId || null)) return fail('Das Schiff ist schon dort');
  if (toId) {
    const target = destination(game, toId);
    if (!target) return fail('Unbekanntes Ziel');
    const status = placeStatus(game, target);
    if (!status.ok) return status;
  }
  if (!transport.away) {
    if (!atMapEdge(game, transport)) return fail('Das Schiff muss zuerst an den Rand der Karte fahren');
    transport.exits = { ...transport.exits, [from || homeId(game)]: { x: transport.x, y: transport.y } };
  }
  transport.path = [];
  transport.voyage = { from, to: toId || null, left: travelTime(game, from, toId) };
  delete transport.away;
  return { ok: true };
}

// Ankunft auf einer Seekarte: Austrittsstelle von früher, sonst die Einfahrt der Karte.
function arriveAtSea(game, transport, seaId) {
  const map = seaMaps(game.world).find((m) => m.id === (seaId || homeId(game)));
  const saved = transport.exits?.[map.id];
  if (saved) return Object.assign(transport, { x: saved.x, y: saved.y });
  if (mapAt(game.world, Math.floor(transport.x), Math.floor(transport.y)) === map) return transport; // ältere Spielstände
  const spot = entrySpot(game, map);
  if (spot) Object.assign(transport, { x: spot.x + 0.5, y: spot.y + 0.5 });
  return transport;
}

// Reisen voranbringen. Gibt die Orte zurück, die dabei zum ersten Mal erreicht wurden;
// alle angekommenen Schiffe kommen in `arrived` ({ transport, to }, to = null: zurück auf der Seekarte der Heimat).
export function updateVoyages(game, dt, arrived = []) {
  const found = [];
  for (const t of game.transports) {
    if (!t.voyage) continue;
    t.voyage.left -= dt;
    if (t.voyage.left > 0) continue;
    const to = t.voyage.to;
    delete t.voyage;
    arrived.push({ transport: t, to });
    const place = to && placeById(game, to);
    if (!place) {
      arriveAtSea(game, t, to);
      continue;
    }
    t.away = to;
    if (!game.discovered.includes(to)) {
      game.discovered.push(to);
      found.push(place);
    }
  }
  return found;
}
