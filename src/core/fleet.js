// Befehle für Schiffe neben Routen: Begleitschutz, Patrouille und selbstständige Versorgung
// (Auftanken und Reparatur im eigenen Hafen). Werte in `supply` (data/rules.json).
// Am Schiff: escortId (begleitetes Schiff), patrol { points: [{x, y}], index }, autoSupply (an/aus),
// supplying (fährt gerade zur Versorgung oder liegt dafür im Hafen), orderAt (nächste Prüfung).
import { nearestPassable } from './pathfinding.js';
import { isAway, isMoving, onSeaMap, passableFor, sendTransport } from './transport.js';
import { dockedAt, loadGood } from './trade.js';
import { dockPoints } from './game.js';
import { dockSpot } from './route.js';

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
const ownDock = (game, t) => dockedAt(game, t)?.building ? dockedAt(game, t) : null;

// Alle Befehle aufheben (z. B. bei einem Fahrbefehl von Hand oder beim Zuteilen zu einer Route).
export function clearOrders(t) {
  t.escortId = null;
  t.patrol = null;
  t.chaseId = null;
  t.supplying = false;
}

export function setEscort(game, t, target) {
  if (!typeOf(game, t).weapon) return { ok: false, reason: `${t.name} hat keine Kanonen und kann keinen Begleitschutz geben` };
  if (target === t) return { ok: false, reason: 'Ein Schiff kann sich nicht selbst begleiten' };
  if (isAway(t)) return { ok: false, reason: `${t.name} ist nicht auf der Seekarte` };
  clearOrders(t);
  t.routeId = null;
  t.escortId = target.id;
  t.orderAt = 0;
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

// Braucht das Schiff den Hafen? Schaden unter `lowHullShare` oder Brennstoff für weniger als `lowFuelSeconds`.
export const needsSupply = (game, t) =>
  hullShare(game, t) < rules(game).lowHullShare || fuelSeconds(game, t) < rules(game).lowFuelSeconds;

// Fertig versorgt: Rumpf ganz und Tank voll (oder kein Brennstoff mehr im Lager).
function serviced(game, t, dock) {
  if (hullShare(game, t) < 1) return false;
  const fuel = typeOf(game, t).fuel;
  if (!fuel) return true;
  const full = (t.cargo[fuel.good] || 0) >= fuel.tank;
  return full || game.stock[dock.territory.id][fuel.good] < 1;
}

// Nächster eigener Hafen bzw. nächste Anlegestelle auf der Seekarte.
function nearestHome(game, t) {
  const territories = new Set(dockPoints(game).map((b) => b.territoryId));
  let best = null;
  for (const id of territories) {
    const spot = dockSpot(game, id, 'ship', t);
    if (spot && (!best || Math.hypot(spot.x - t.x, spot.y - t.y) < Math.hypot(best.x - t.x, best.y - t.y))) best = spot;
  }
  return best;
}

// Im eigenen Hafen: Brennstoff bis `fuel.tank` aus dem Inselvorrat nachladen (Mindestbestand gilt).
function refuel(game, t) {
  const fuel = typeOf(game, t).fuel;
  if (!fuel || isMoving(t) || !ownDock(game, t)) return;
  const missing = fuel.tank - (t.cargo[fuel.good] || 0);
  if (missing >= 1) loadGood(game, t, fuel.good, Math.floor(missing));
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

function patrol(game, t) {
  if (isMoving(t) || t.patrol.points.length < 2) return;
  t.patrol.index = (t.patrol.index + 1) % t.patrol.points.length;
  const p = t.patrol.points[t.patrol.index];
  sendTransport(game, t, p.x, p.y);
}

// Ein Simulationsschritt. Gibt Meldungen zurück: { kind: 'supplying' | 'supplied', transport }.
export function updateFleet(game) {
  const reports = [];
  for (const t of onSeaMap(game)) {
    refuel(game, t);
    if (game.time < (t.orderAt || 0)) continue;
    t.orderAt = game.time + CHECK_SECONDS;
    const again = game.time >= (t.supplyAgainAt || 0);
    if (t.autoSupply && again && !t.supplying && needsSupply(game, t) && !ownDock(game, t)) {
      const home = nearestHome(game, t);
      if (home && sendTransport(game, t, home.x, home.y).ok) {
        t.supplying = true;
        t.chaseId = null;
        reports.push({ kind: 'supplying', transport: t });
      }
    }
    if (t.supplying) {
      const dock = ownDock(game, t);
      if (dock && serviced(game, t, dock)) {
        t.supplying = false;
        // Ohne Brennstoff im Lager: eine Weile nicht wieder umkehren, sonst pendelt das Schiff.
        if (needsSupply(game, t)) t.supplyAgainAt = game.time + 60;
        reports.push({ kind: 'supplied', transport: t });
      } else if (!dock && !isMoving(t)) {
        const home = nearestHome(game, t);
        if (home) sendTransport(game, t, home.x, home.y);
      }
      if (t.supplying) continue;
    }
    if (t.chaseId != null) continue; // Verfolgung (src/core/combat.js) geht vor
    if (t.escortId != null) follow(game, t);
    else if (t.patrol) patrol(game, t);
  }
  return reports;
}
