// Befehle für Schiffe neben Routen: Begleitschutz, Patrouille und selbstständige Versorgung
// (Reparatur an einer eigenen Werft, Auftanken am eigenen Hafen oder an einer Anlegestelle). Werte in `supply` (data/rules.json).
// Am Schiff: escortId (begleitetes Schiff), patrol { points: [{x, y}], index }, autoSupply (an/aus),
// supplying ('repair' zur Werft, 'fuel' zum Hafen, sonst false), orderAt (nächste Prüfung).
import { nearestPassable } from './pathfinding.js';
import { mapAt } from './world.js';
import { distanceToRect } from './footprint.js';
import { isAway, isMoving, onSeaMap, passableFor, sendTransport } from './transport.js';
import { dockedAt, loadGood, reserveOf } from './trade.js';
import { dockPoints } from './game.js';
import { dockSpot } from './route.js';
import { followLeader } from './squadron.js';
import { enemyShips } from './war.js';

const typeOf = (game, t) => game.data.transportById[t.type];
const rules = (game) => game.data.rules.supply;
const CHECK_SECONDS = 1;

// Sekunden Fahrt, die der Brennstoff an Bord noch reicht (ohne Brennstoffbedarf: Infinity).
export function fuelSeconds(game, t) {
  const fuel = typeOf(game, t).fuel;
  if (!fuel) return Infinity;
  return (t.cargo[fuel.good] || 0) * fuel.secondsPerUnit + (t.steam || 0);
}

const hullShare = (game, t) => (t.hull ?? typeOf(game, t).hull) / typeOf(game, t).hull;
const ownDock = (game, t) => {
  const dock = dockedAt(game, t);
  return dock?.building && !dock.rival ? dock : null; // nicht am Hafen eines Konkurrenten tanken
};

// Alle Befehle aufheben (z. B. bei einem Fahrbefehl von Hand oder beim Zuteilen zu einer Route).
export function clearOrders(t) {
  t.escortId = null;
  t.patrol = null;
  t.chaseId = null;
  t.supplying = false;
  t.fleetMove = null;
}

export function setEscort(game, t, target) {
  if (!typeOf(game, t).weapon) return { ok: false, reason: `${t.name} hat keine Kanonen und kann keinen Begleitschutz geben` };
  if (target === t) return { ok: false, reason: 'Ein Schiff kann sich nicht selbst begleiten' };
  if (isAway(t)) return { ok: false, reason: `${t.name} ist nicht auf der Seekarte` };
  clearOrders(t);
  t.routeId = null;
  t.escortId = target.id;
  t.orderAt = 0;
  followLeader(game, t); // übrige Schiffe der Flotte folgen dem Begleitschiff
  return { ok: true };
}

// Patrouille: das Schiff fährt die Punkte der Reihe nach ab, immer wieder. Der erste Punkt ist die Stelle, an der es steht.
export function addPatrolPoint(game, t, point) {
  if (!typeOf(game, t).weapon) return { ok: false, reason: `${t.name} hat keine Kanonen und kann nicht patrouillieren` };
  if (isAway(t)) return { ok: false, reason: `${t.name} ist nicht auf der Seekarte` };
  const spot = nearestPassable(passableFor(game, 'ship'), point.x, point.y, 20);
  if (!spot) return { ok: false, reason: 'Dort kann das Schiff nicht hinfahren' };
  if (!t.patrol) {
    clearOrders(t);
    t.routeId = null;
    t.patrol = { points: [{ x: Math.floor(t.x), y: Math.floor(t.y) }], index: 0 };
    followLeader(game, t); // übrige Schiffe der Flotte folgen auf der Patrouille
  }
  t.patrol.points.push(spot);
  t.orderAt = 0;
  return { ok: true, count: t.patrol.points.length };
}

export const stopPatrol = (t) => {
  t.patrol = null;
};

export function setAutoSupply(t, on) {
  t.autoSupply = !!on;
  if (!on) t.supplying = false;
}

// Versorgung: Reparatur an einer eigenen Werft, Brennstoff an Hafen oder Anlegestelle.
export const needsRepair = (game, t) => hullShare(game, t) < rules(game).lowHullShare;
export const needsFuel = (game, t) => fuelSeconds(game, t) < rules(game).lowFuelSeconds;
// Munition: ohne Schwarzpulver an Bord (angebrochene Einheit zählt nicht) muss ein Kriegsschiff nachladen.
export const needsAmmo = (game, t) => {
  const ammo = typeOf(game, t).weapon?.ammo;
  return !!ammo && (t.cargo[ammo.good] || 0) < 1;
};
export const needsSupply = (game, t) => needsRepair(game, t) || needsFuel(game, t) || needsAmmo(game, t);

// Fertige, nicht stillgelegte Werften (dort wird repariert).
const shipyards = (game) => game.buildings.filter((b) => game.data.buildingById[b.type].shipyard && !b.site && !b.paused && !b.wrecked);

// Werft, an der das Schiff gerade liegt (stehend in Anlegeweite), sonst null.
export function shipyardNear(game, t) {
  if (isMoving(t) || isAway(t)) return null;
  const range = game.data.rules.dockRange;
  return shipyards(game).find((b) => distanceToRect(t.x - 0.5, t.y - 0.5, b.x, b.y, b.w, b.h) <= range) || null;
}

// Nur Ziele auf derselben Seekarte wie das Schiff (über den Kartenrand fährt die Selbstversorgung nicht).
const closest = (game, t, spots) =>
  spots.filter((s) => s && mapAt(game.world, Math.floor(t.x), Math.floor(t.y)) === mapAt(game.world, s.x, s.y)).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0] || null;

// Wasserkachel in Anlegeweite der nächsten Werft.
function nearestShipyard(game, t) {
  const passable = passableFor(game, 'ship');
  const range = game.data.rules.dockRange;
  return closest(
    game,
    t,
    shipyards(game).map((b) => {
      const spot = nearestPassable(passable, Math.floor(b.x + b.w / 2), Math.floor(b.y + b.h / 2), range + 2);
      return spot && distanceToRect(spot.x, spot.y, b.x, b.y, b.w, b.h) <= range ? spot : null;
    }),
  );
}

// Fahrbefehl von Hand: zur nächsten Werft (dort wird repariert). Hebt Route und andere Befehle auf.
export function sendToShipyard(game, t) {
  if (isAway(t)) return { ok: false, reason: `${t.name} ist nicht auf der Seekarte` };
  if (shipyardNear(game, t)) return { ok: false, reason: `${t.name} liegt schon an einer Werft` };
  const spot = nearestShipyard(game, t);
  if (!spot) return { ok: false, reason: 'Keine fertige, betriebene eigene Werft erreichbar' };
  const result = sendTransport(game, t, spot.x, spot.y);
  if (!result.ok) return result;
  clearOrders(t);
  t.routeId = null;
  return { ok: true };
}

// Vorräte an Bord, die das Schiff selbst nachlädt: Brennstoff (`fuel`) und Munition (`weapon.ammo`), je mit `good` und `tank`.
const supplies = (game, t) => [typeOf(game, t).fuel, typeOf(game, t).weapon?.ammo].filter(Boolean);

// Was das Schiff gerade braucht: Brennstoff, wenn er knapp wird, Munition, wenn keine ganze Einheit mehr an Bord ist.
const wanted = (game, t) => {
  const goods = [];
  if (needsFuel(game, t)) goods.push(typeOf(game, t).fuel.good);
  if (needsAmmo(game, t)) goods.push(typeOf(game, t).weapon.ammo.good);
  return goods;
};

// Ladbare Menge im Inselvorrat (über dem Mindestbestand).
const spare = (game, territoryId, good) => (game.stock[territoryId]?.[good] || 0) - reserveOf(game, territoryId, good);
const hasAny = (game, territoryId, goods) => goods.some((g) => spare(game, territoryId, g) >= 1);

// Nächster eigener Hafen bzw. nächste Anlegestelle auf der Seekarte, deren Insel das Gebrauchte hat (Wunsch Nutzer):
// zuerst eine Insel mit allem, sonst eine mit wenigstens einem davon; ohne Material nirgends: null.
function nearestHome(game, t, goods, except = null) {
  const territories = [...new Set(dockPoints(game).map((b) => b.territoryId))].filter((id) => id !== except);
  const spots = (ids) => closest(game, t, ids.map((id) => dockSpot(game, id, 'ship', t)));
  const all = territories.filter((id) => goods.every((g) => spare(game, id, g) >= 1));
  return spots(all) || spots(territories.filter((id) => hasAny(game, id, goods)));
}

// Am eigenen Hafen: Brennstoff und Munition bis `tank` aus dem Inselvorrat nachladen (Mindestbestand gilt).
function refuel(game, t) {
  if (isMoving(t) || !ownDock(game, t)) return;
  for (const s of supplies(game, t)) {
    const missing = s.tank - (t.cargo[s.good] || 0);
    if (missing >= 1) loadGood(game, t, s.good, Math.floor(missing));
  }
}

// Alles voll oder nichts mehr im Lager dieses Hafens.
function tanked(game, t, dock) {
  return supplies(game, t).every((s) => (t.cargo[s.good] || 0) >= s.tank || spare(game, dock.territory.id, s.good) < 1);
}

// Nächstes Versorgungsziel: zuerst Reparatur (Werft), dann Brennstoff (Hafen). { kind, spot } oder null.
function nextStop(game, t) {
  if (needsRepair(game, t) && !shipyardNear(game, t)) {
    const spot = nearestShipyard(game, t);
    if (spot) return { kind: 'repair', spot };
  }
  const goods = wanted(game, t);
  const dock = ownDock(game, t);
  // Liegt es an einem eigenen Hafen, der etwas davon hat, lädt es hier; sonst zum nächsten Hafen mit dem Material.
  if (goods.length && !(dock && hasAny(game, dock.territory.id, goods))) {
    const spot = nearestHome(game, t, goods, dock?.territory.id);
    if (spot) return { kind: 'fuel', spot };
  }
  return null;
}

// Liegt das Schiff gerade zur Versorgung an der richtigen Stelle und ist noch nicht fertig?
function stillServicing(game, t) {
  if (t.supplying === 'repair') return !!shipyardNear(game, t) && hullShare(game, t) < 1;
  const dock = ownDock(game, t);
  return !!dock && !tanked(game, t, dock);
}

function supply(game, t, reports) {
  if (t.supplying && (isMoving(t) || stillServicing(game, t))) return;
  const next = nextStop(game, t);
  if (next && sendTransport(game, t, next.spot.x, next.spot.y).ok) {
    if (!t.supplying) reports.push({ kind: 'supplying', transport: t, to: next.kind });
    t.supplying = next.kind;
    t.chaseId = null;
    return;
  }
  if (t.supplying) {
    t.supplying = false;
    // Noch nicht versorgt (keine Werft, kein Brennstoff im Lager): eine Weile nicht wieder umkehren, sonst pendelt das Schiff.
    if (needsSupply(game, t)) t.supplyAgainAt = game.time + 60;
    reports.push({ kind: 'supplied', transport: t, partly: needsSupply(game, t) });
  }
}

function follow(game, t) {
  const target = game.transports.find((s) => s.id === t.escortId);
  if (!target) {
    t.escortId = null;
    return;
  }
  if (isAway(target)) return; // wartet, bis das begleitete Schiff zurück ist
  const distance = Math.hypot(target.x - t.x, target.y - t.y);
  if (distance > rules(game).escortDistance) {
    // Nur bis kurz vor das begleitete Schiff fahren, nicht darauf.
    if (sendTransport(game, t, Math.floor(target.x), Math.floor(target.y)).ok && t.path.length > 2) t.path.length -= 2;
  } else if (!isMoving(target)) t.path = [];
}

// Kriegsschiff auf Patrouille: Erkennt es ein Piratenschiff in Sichtweite (auf derselben Seekarte), greift es an.
// Die Verfolgung läuft dann in src/core/combat.js; ist der Pirat versenkt oder abgezogen, geht die Patrouille weiter.
function engage(game, t, reports) {
  if (!typeOf(game, t).weapon) return false;
  const sight = typeOf(game, t).sight;
  const here = mapAt(game.world, Math.floor(t.x), Math.floor(t.y));
  let best = null;
  for (const p of enemyShips(game)) {
    const d = Math.hypot(p.x - t.x, p.y - t.y);
    if (d <= sight && mapAt(game.world, Math.floor(p.x), Math.floor(p.y)) === here && (!best || d < best.d)) best = { p, d };
  }
  if (!best) return false;
  t.chaseId = best.p.id;
  sendTransport(game, t, Math.floor(best.p.x), Math.floor(best.p.y));
  reports.push({ kind: 'engaging', transport: t, pirate: best.p });
  return true;
}

function patrol(game, t) {
  if (isMoving(t) || t.patrol.points.length < 2) return;
  t.patrol.index = (t.patrol.index + 1) % t.patrol.points.length;
  const p = t.patrol.points[t.patrol.index];
  sendTransport(game, t, p.x, p.y);
}

// Ein Simulationsschritt. Gibt Meldungen zurück: { kind: 'supplying' | 'supplied' | 'engaging', transport, pirate }.
export function updateFleet(game) {
  const reports = [];
  for (const t of onSeaMap(game)) {
    refuel(game, t);
    if (game.time < (t.orderAt || 0)) continue;
    t.orderAt = game.time + CHECK_SECONDS;
    if (t.supplying === true) t.supplying = false; // ältere Spielstände
    if (t.supplying || (t.autoSupply && game.time >= (t.supplyAgainAt || 0) && needsSupply(game, t))) supply(game, t, reports);
    if (t.supplying) continue;
    if (t.chaseId != null) continue; // Verfolgung (src/core/combat.js) geht vor
    if (t.escortId != null) follow(game, t);
    else if (t.patrol && !engage(game, t, reports)) patrol(game, t);
  }
  return reports;
}
