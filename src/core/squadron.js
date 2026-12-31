// Flotten (Wunsch Nutzer): mehrere Schiffe als Verband. Fahrbefehle gelten für alle; sie fahren im Tempo des langsamsten.
// Kriegsschiffe einer Flotte kämpfen gemeinsam: Verfolgt eines einen Piraten, folgen die anderen.
// Patrouille und Begleitschutz: das befohlene Schiff führt, die anderen begleiten es.
// game.fleets = [{ id, name }]; am Schiff fleetId und fleetMove (Kennung des gemeinsamen Fahrbefehls).
import { isAway, sendTransport } from './transport.js';
import { mapAt } from './world.js';
import { nearestPassable } from './pathfinding.js';
import { passableFor } from './transport.js';
import { assignTransport } from './route.js';
import { chasePirate } from './combat.js';
import { enemyById } from './war.js';
import { clearOrders } from './fleet.js';

const typeOf = (game, t) => game.data.transportById[t.type];
const mapOfShip = (game, t) => mapAt(game.world, Math.floor(t.x), Math.floor(t.y));

export const fleetById = (game, id) => game.fleets.find((f) => f.id === id) || null;

// Alle Schiffe einer Flotte (auch unterwegs über den Kartenrand).
export const fleetShips = (game, fleetId) => game.transports.filter((t) => t.fleetId === fleetId);

// Mitglieder, die zusammen mit t Befehle ausführen: dieselbe Flotte, auf derselben Seekarte. Ohne Flotte nur t selbst.
export function fleetMembers(game, t) {
  if (t.fleetId == null) return [t];
  const here = mapOfShip(game, t);
  return fleetShips(game, t.fleetId).filter((m) => m === t || (!isAway(m) && mapOfShip(game, m) === here));
}

// Flotte aus mehreren Schiffen bilden. Die Schiffe verlassen Routen und frühere Flotten.
export function createFleet(game, ships, name = null) {
  const list = ships.filter((t) => !isAway(t) && !typeOf(game, t).enemy);
  if (!list.length) return { ok: false, reason: 'Keine Schiffe auf der Seekarte gewählt' };
  const here = mapOfShip(game, list[0]);
  if (list.some((t) => mapOfShip(game, t) !== here)) return { ok: false, reason: 'Alle Schiffe einer Flotte müssen auf derselben Seekarte sein' };
  for (const t of list) leaveFleet(game, t);
  let number = game.fleets.length + 1;
  while (game.fleets.some((f) => f.name === `Flotte ${number}`)) number++;
  const fleet = { id: game.nextId++, name: name || `Flotte ${number}` };
  game.fleets.push(fleet);
  for (const t of list) joinFleet(game, t, fleet.id);
  return { ok: true, fleet };
}

// Einer Flotte beitreten (verlässt dabei Route und Befehle).
export function joinFleet(game, t, fleetId) {
  if (!fleetById(game, fleetId)) return { ok: false, reason: 'Unbekannte Flotte' };
  if (t.fleetId != null && t.fleetId !== fleetId) leaveFleet(game, t);
  if (t.routeId != null) assignTransport(game, t, null);
  clearOrders(t);
  t.fleetId = fleetId;
  return { ok: true };
}

// Flotte verlassen. Ist kein Schiff mehr darin, löst sich die Flotte auf.
export function leaveFleet(game, t) {
  const id = t.fleetId;
  if (id == null) return;
  t.fleetId = null;
  t.fleetMove = null;
  for (const m of game.transports) if (m.escortId === t.id && m.fleetId === id) m.escortId = null;
  if (!fleetShips(game, id).length) game.fleets = game.fleets.filter((f) => f.id !== id);
}

// Flotte auflösen: alle Schiffe bleiben, wo sie sind, ohne Flotte.
export function dissolveFleet(game, fleetId) {
  for (const m of fleetShips(game, fleetId)) Object.assign(m, { fleetId: null, fleetMove: null });
  game.fleets = game.fleets.filter((f) => f.id !== fleetId);
}

export function renameFleet(game, fleetId, name) {
  const fleet = fleetById(game, fleetId);
  if (fleet && name.trim()) fleet.name = name.trim().slice(0, 30);
}

// Plätze um das Ziel, damit die Schiffe nicht übereinander liegen: Ziel selbst, dann ein Ring.
const OFFSETS = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2], [-2, 0], [0, -2]];

// Fahrbefehl an die Flotte von t: alle fahren los, im Tempo des langsamsten.
export const sendFleet = (game, t, x, y) => sendGroup(game, fleetMembers(game, t), x, y);

// Fahrbefehl an mehrere Schiffe (Flotte oder Auswahl per Rahmen): Plätze rund um das Ziel, gemeinsames Tempo.
export function sendGroup(game, members, x, y) {
  const passable = passableFor(game, 'ship');
  const token = game.nextId++;
  let ok = 0;
  let reason = null;
  members.forEach((m, i) => {
    const [dx, dy] = OFFSETS[i % OFFSETS.length];
    const spot = (i && nearestPassable(passable, x + dx, y + dy, 3)) || { x, y };
    if (m.routeId != null) assignTransport(game, m, null);
    clearOrders(m);
    const result = sendTransport(game, m, spot.x, spot.y);
    if (result.ok) {
      ok++;
      m.fleetMove = members.length > 1 ? token : null;
    } else reason = result.reason;
  });
  return ok ? { ok: true, count: ok } : { ok: false, reason };
}

// Gemeinsames Tempo: Schiffe desselben Flottenbefehls, die noch fahren, richten sich nach dem langsamsten.
export function fleetSpeed(game, t, speedOf) {
  if (t.fleetMove == null || !t.path.length) return speedOf(game, t);
  let speed = speedOf(game, t);
  for (const m of fleetShips(game, t.fleetId)) {
    if (m !== t && m.fleetMove === t.fleetMove && m.path.length && !isAway(m)) speed = Math.min(speed, speedOf(game, m));
  }
  return speed;
}

// Alle Kriegsschiffe der Flotte verfolgen den Piraten.
export function chaseWithFleet(game, t, pirate) {
  const shooters = fleetMembers(game, t).filter((m) => typeOf(game, m).weapon);
  if (!shooters.length) return { ok: false, reason: `${t.name} hat keine Kanonen` };
  let ok = 0;
  for (const m of shooters) if (chasePirate(game, m, pirate).ok) ok++;
  return ok ? { ok: true, count: ok } : { ok: false, reason: 'Der Pirat ist nicht erreichbar' };
}

// Die übrigen Schiffe der Flotte folgen dem Führungsschiff (für Patrouille und Begleitschutz).
export function followLeader(game, leader) {
  for (const m of fleetMembers(game, leader)) {
    if (m === leader) continue;
    if (m.routeId != null) assignTransport(game, m, null);
    clearOrders(m);
    m.escortId = leader.id;
    m.fleetMove = null;
  }
}

// Gemeinsam kämpfen: Verfolgt ein Schiff der Flotte einen Piraten, schliessen sich freie Kriegsschiffe an.
export function updateSquadrons(game) {
  // Leere Flotten auflösen (Schiffe gesunken oder Routen zugeteilt).
  game.fleets = game.fleets.filter((f) => fleetShips(game, f.id).length);
  for (const fleet of game.fleets) {
    const ships = fleetShips(game, fleet.id).filter((t) => !isAway(t));
    const hunter = ships.find((t) => t.chaseId != null && enemyById(game, t.chaseId));
    if (!hunter) continue;
    const pirate = enemyById(game, hunter.chaseId);
    for (const t of ships) {
      if (t === hunter || t.chaseId != null || t.supplying || !typeOf(game, t).weapon) continue;
      if (mapOfShip(game, t) !== mapOfShip(game, hunter)) continue;
      const patrol = t.patrol;
      const escortId = t.escortId;
      if (chasePirate(game, t, pirate).ok) Object.assign(t, { patrol, escortId }); // nach dem Kampf weiter wie vorher
    }
  }
}
