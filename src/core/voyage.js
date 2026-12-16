// Reisen über den Kartenrand: Orte ausserhalb der Karte (Gebiete mit `offMap`, z. B. das Rheintor).
// Ein Schiff fährt an den Rand der Seekarte und reist von dort zum Ort (Reisezeit `travelTime` des Orts).
// Am Ort liegt es an (transport.away = Ort), unterwegs ist transport.voyage = { from, to, left }.
// Zurück kommt es an der Stelle des Rands an, an der es die Karte verlassen hat (x, y bleiben erhalten).
import { nearestPassable } from './pathfinding.js';
import { isAway, passableFor } from './transport.js';

export { isAway };
export const offMapPlaces = (game) => game.world.territories.filter((t) => t.offMap);
const placeById = (game, id) => game.world.territories.find((t) => t.id === id && t.offMap) || null;

// Ist der Ort als Ziel wählbar? Gesperrt bis zu seiner Forschung.
export function placeStatus(game, place) {
  const research = place.unlock?.research;
  if (research && !game.researched.includes(research)) {
    return { ok: false, reason: `Braucht Forschung «${game.data.researchById[research].name}»` };
  }
  return { ok: true };
}

// Liegt das Schiff am Rand der Seekarte (höchstens `mapEdge` Kacheln entfernt)?
export function atMapEdge(game, transport) {
  if (isAway(transport)) return false;
  const { width, height } = game.world;
  const distance = Math.min(transport.x, transport.y, width - transport.x, height - transport.y);
  return distance <= game.data.rules.mapEdge + 0.5;
}

// Nächste befahrbare Kachel am Kartenrand, von der Position des Schiffs aus.
export function edgeSpot(game, transport, kind = 'ship') {
  const { width, height } = game.world;
  const edge = game.data.rules.mapEdge;
  const x = Math.min(width - 1, Math.max(0, Math.floor(transport.x)));
  const y = Math.min(height - 1, Math.max(0, Math.floor(transport.y)));
  const candidates = [
    { x: 0, y },
    { x: width - 1, y },
    { x, y: 0 },
    { x, y: height - 1 },
  ].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  const passable = passableFor(game, kind);
  for (const c of candidates) {
    const spot = nearestPassable(passable, c.x, c.y, 20);
    if (spot && Math.min(spot.x, spot.y, width - 1 - spot.x, height - 1 - spot.y) <= edge) return spot;
  }
  return null;
}

// Reisezeit zwischen zwei Orten (null = Seekarte).
export function travelTime(game, fromId, toId) {
  return [fromId, toId].reduce((sum, id) => sum + (id ? placeById(game, id).travelTime : 0), 0);
}

// Reise beginnen: von der Seekarte (Schiff am Rand) zu einem Ort, von einem Ort zurück (toId = null) oder weiter.
export function startVoyage(game, transport, toId) {
  const fail = (reason) => ({ ok: false, reason });
  if (transport.voyage) return fail('Das Schiff ist schon unterwegs');
  const from = transport.away || null;
  if (from === (toId || null)) return fail('Das Schiff ist schon dort');
  if (toId) {
    const place = placeById(game, toId);
    if (!place) return fail('Unbekanntes Ziel');
    const status = placeStatus(game, place);
    if (!status.ok) return status;
  }
  if (!from && !atMapEdge(game, transport)) return fail('Das Schiff muss zuerst an den Rand der Karte fahren');
  transport.path = [];
  transport.voyage = { from, to: toId || null, left: travelTime(game, from, toId) };
  delete transport.away;
  return { ok: true };
}

// Reisen voranbringen. Gibt die Orte zurück, die dabei zum ersten Mal erreicht wurden;
// alle angekommenen Schiffe kommen in `arrived` ({ transport, to }, to = null: zurück auf der Seekarte).
export function updateVoyages(game, dt, arrived = []) {
  const found = [];
  for (const t of game.transports) {
    if (!t.voyage) continue;
    t.voyage.left -= dt;
    if (t.voyage.left > 0) continue;
    const to = t.voyage.to;
    delete t.voyage;
    arrived.push({ transport: t, to });
    if (!to) continue;
    t.away = to;
    if (!game.discovered.includes(to)) {
      game.discovered.push(to);
      found.push(placeById(game, to));
    }
  }
  return found;
}
