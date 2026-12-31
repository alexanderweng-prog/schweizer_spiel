// Befehle des Spielers an die Simulation. Die Oberfläche ändert das Spiel nie direkt, sondern schickt einen Befehl
// mit Namen und einfachen Werten (Kennungen statt Objekte). So läuft er gleich, ob die Simulation im selben Thread
// oder in einem Web Worker läuft (src/sim/), und später auch auf einem Server (Mehrspieler).
// Ergebnisse enthalten nur einfache Werte (ok, reason, Zahlen, Namen).
import { demolish, levelUp, placeBuilding, setPaused, settleFrom } from './game.js';
import { downgradeHouse, upgradeHouse } from './population.js';
import { placeBlueprint } from './blueprint.js';
import { renameTransport, sendTransport } from './transport.js';
import { loadGood, setReserve, unloadGood } from './trade.js';
import { addStop, assignTransport, createRoute, deleteRoute, moveStop, removeStop, renameRoute, routeById, setOrder, setRouteActive } from './route.js';
import { cancelOrder, orderTransport } from './shipyard.js';
import { startResearch } from './progress.js';
import { setDifficulty } from './events.js';
import { chasePirate } from './combat.js';
import { declareWar, enemyById, makePeace } from './war.js';
import { addPatrolPoint, clearOrders, sendToShipyard, setAutoSupply, setEscort, stopPatrol } from './fleet.js';
import { landTroops } from './conquest.js';
import { chaseWithFleet, createFleet, dissolveFleet, joinFleet, leaveFleet, renameFleet, sendFleet, sendGroup } from './squadron.js';
import { startVoyage } from './voyage.js';
import { cancelTreaty, signTreaty } from './treaty.js';

const GONE = { ok: false, reason: 'Nicht mehr vorhanden' };

const building = (game, id) => game.buildings.find((b) => b.id === id) || null;
const ship = (game, id) => game.transports.find((t) => t.id === id) || null;
const ships = (game, ids) => game.transports.filter((t) => ids.includes(t.id));
const rival = (game, id) => (game.rivals || []).find((r) => r.id === id) || null;

// Befehl mit Gebäude, Schiff, Route oder Konkurrent: fehlt das Objekt (abgerissen, gesunken), nichts tun.
const withBuilding = (fn) => (game, args) => {
  const b = building(game, args.id);
  return b ? fn(game, b, args) : GONE;
};
const withShip = (fn) => (game, args) => {
  const t = ship(game, args.id);
  return t ? fn(game, t, args) : GONE;
};
const withRoute = (fn) => (game, args) => {
  const route = routeById(game, args.routeId);
  return route ? fn(game, route, args) : GONE;
};
const withRival = (fn) => (game, args) => {
  const r = rival(game, args.rivalId);
  return r ? fn(game, r, args) : GONE;
};

export const COMMANDS = {
  // Bauen
  place: (game, { type, x, y, rotated }) => placeBuilding(game, type, x, y, rotated),
  demolish: (game, { x, y }) => demolish(game, x, y),
  blueprint: (game, { plan, x, y }) => placeBlueprint(game, plan, x, y),
  pause: withBuilding((game, b, { paused }) => setPaused(game, b, paused)),
  upgrade: withBuilding((game, b) => upgradeHouse(game, b)),
  downgrade: withBuilding((game, b) => downgradeHouse(game, b)),
  levelUp: withBuilding((game, b) => {
    const result = levelUp(game, b);
    return { ...result, level: result.level?.name };
  }),
  order: withBuilding((game, b, { transport }) => orderTransport(game, b, transport)),
  cancelOrder: withBuilding((game, b, { index }) => cancelOrder(game, b, index)),
  reserve: (game, { territoryId, good, amount }) => setReserve(game, territoryId, good, amount),
  research: (game, { id }) => {
    const result = startResearch(game, id);
    return { ...result, unlocked: result.unlocked?.map((t) => t.name), era: result.era?.name };
  },
  difficulty: (game, { id }) => setDifficulty(game, id),

  // Schiffe
  settle: withShip((game, t) => {
    const result = settleFrom(game, t);
    return { ...result, building: undefined, territoryId: result.building?.territoryId };
  }),
  load: withShip((game, t, { good, amount, useStore }) => loadGood(game, t, good, amount, { useStore })),
  unload: withShip((game, t, { good, amount, useStore }) => unloadGood(game, t, good, amount, { useStore })),
  rename: withShip((game, t, { name }) => renameTransport(t, name)),
  assignRoute: withShip((game, t, { routeId }) => assignTransport(game, t, routeId)),
  // Fahrbefehl von Hand: hebt Begleitschutz und Patrouille auf; ein Mitglied einer Flotte fährt mit der Flotte.
  send: withShip((game, t, { x, y }) => {
    clearOrders(t);
    return t.fleetId != null ? sendFleet(game, t, x, y) : sendTransport(game, t, x, y);
  }),
  sendGroup: (game, { ids, x, y }) => sendGroup(game, ships(game, ids), x, y),
  // Verfolgen; mit `group` alle gewählten Kriegsschiffe (ohne Flottenbefehl).
  chase: withShip((game, t, { enemyId }) => {
    const enemy = enemyById(game, enemyId);
    if (!enemy) return GONE;
    return t.fleetId != null ? chaseWithFleet(game, t, enemy) : chasePirate(game, t, enemy);
  }),
  chaseGroup: (game, { ids, enemyId }) => {
    const enemy = enemyById(game, enemyId);
    if (!enemy) return GONE;
    const shooters = ships(game, ids).filter((t) => game.data.transportById[t.type].weapon);
    shooters.forEach((t) => chasePirate(game, t, enemy));
    return { ok: true, count: shooters.length };
  },
  escort: withShip((game, t, { targetId }) => {
    const target = ship(game, targetId);
    return target ? setEscort(game, t, target) : GONE;
  }),
  escortStop: withShip((game, t) => {
    t.escortId = null;
    return { ok: true };
  }),
  patrolPoint: withShip((game, t, { x, y }) => addPatrolPoint(game, t, { x, y })),
  patrolStop: withShip((game, t) => stopPatrol(t)),
  autoSupply: withShip((game, t, { on }) => setAutoSupply(t, on)),
  toShipyard: withShip((game, t) => sendToShipyard(game, t)),
  land: withShip((game, t) => {
    const result = landTroops(game, game, t);
    return { ...result, battle: undefined, territoryId: result.battle?.territoryId };
  }),
  // Reise über den Kartenrand von Hand: nimmt das Schiff aus seiner Route.
  voyage: withShip((game, t, { to }) => {
    const route = t.routeId != null ? routeById(game, t.routeId) : null;
    const result = startVoyage(game, t, to);
    if (result.ok && route) assignTransport(game, t, null);
    return { ...result, leftRoute: result.ok && route ? route.name : undefined, left: t.voyage?.left };
  }),

  // Flotten
  fleetNew: (game, { ids }) => {
    const result = createFleet(game, ships(game, ids));
    return { ...result, fleet: undefined, name: result.fleet?.name };
  },
  fleetJoin: withShip((game, t, { fleetId }) => joinFleet(game, t, fleetId)),
  fleetLeave: withShip((game, t) => leaveFleet(game, t)),
  fleetDissolve: (game, { fleetId }) => dissolveFleet(game, fleetId),
  fleetRename: (game, { fleetId, name }) => renameFleet(game, fleetId, name),

  // Handelsrouten
  routeNew: (game) => ({ ok: true, id: createRoute(game).id }),
  routeRename: withRoute((game, route, { name }) => renameRoute(route, name)),
  routeAddStop: withRoute((game, route, { territoryId }) => addStop(game, route, territoryId)),
  routeRemoveStop: withRoute((game, route, { index }) => removeStop(game, route, index)),
  routeMove: withRoute((game, route, { index, dir }) => moveStop(game, route, index, dir)),
  routeOrder: withRoute((game, route, { index, good, order }) => setOrder(route, index, good, order)),
  routeActive: withRoute((game, route, { active }) => setRouteActive(route, active)),
  routeDelete: withRoute((game, route) => deleteRoute(game, route)),

  // Konkurrenten
  treaty: withRival((game, r, { kind }) => signTreaty(game, r, kind)),
  cancelTreaty: withRival((game, r) => cancelTreaty(game, r)),
  war: withRival((game, r) => declareWar(game, r)),
  peace: withRival((game, r) => makePeace(game, r)),
};

// Nur einfache Werte zurückgeben (Ergebnisse gehen als Nachricht über die Thread-Grenze).
const plain = (result) => {
  const out = { ok: result?.ok !== false };
  if (result && typeof result === 'object') {
    for (const [k, v] of Object.entries(result)) {
      if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[k] = v;
      else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) out[k] = v;
    }
  }
  return out;
};

export function runCommand(game, name, args = {}) {
  const fn = COMMANDS[name];
  if (!fn) return { ok: false, reason: `Unbekannter Befehl: ${name}` };
  return plain(fn(game, args));
}
