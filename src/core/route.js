// Handelsrouten: Ein Transportmittel fährt Halte der Reihe nach ab und lädt dort nach Anweisung.
// Halt: { territoryId, orders: { wood: { load: 10 }, clay: { unload: true } } }
import { nearestPassable } from './pathfinding.js';
import { distanceToRect } from './footprint.js';
import { isMoving, passableFor, sendTransport } from './transport.js';
import { dockedAt, loadGood, traderPost, unloadGood } from './trade.js';
import { dockPoints } from './game.js';

const territoryById = (game, id) => game.world.territories.find((t) => t.id === id);

// Kann man an diesem Gebiet anlegen? (eigener Hafen oder Anlegestelle, entdeckter Händler)
export function canDockAt(game, territoryId) {
  const territory = territoryById(game, territoryId);
  if (territory.trader) return game.discovered.includes(territoryId);
  return dockPoints(game, territoryId).length > 0;
}

// Wasserkachel in Anlegeweite des Hafens, einer Anlegestelle oder des Händlerpostens.
// Mit `from` (z. B. Position des Schiffs) wird der nächstgelegene Anlegepunkt gewählt.
export function dockSpot(game, territoryId, kind = 'ship', from = null) {
  const territory = territoryById(game, territoryId);
  const passable = passableFor(game, kind);
  const range = game.data.rules.dockRange;
  const areas = territory.trader ? [{ ...traderPost(territory), w: 1, h: 1 }] : dockPoints(game, territoryId);
  if (from) areas.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  for (const a of areas) {
    const spot = nearestPassable(passable, Math.floor(a.x + a.w / 2), Math.floor(a.y + a.h / 2), range + 2);
    if (spot && distanceToRect(spot.x, spot.y, a.x, a.y, a.w, a.h) <= range) return spot;
  }
  return null;
}

export function addStop(game, transport, territoryId) {
  if (!canDockAt(game, territoryId)) return { ok: false, reason: 'Dort gibt es keinen Hafen, keine Anlegestelle und keinen Händler' };
  transport.route ??= { stops: [], index: 0, active: false };
  transport.route.stops.push({ territoryId, orders: {} });
  return { ok: true };
}

export function removeStop(transport, index) {
  const route = transport.route;
  route.stops.splice(index, 1);
  route.index = 0;
  if (route.stops.length < 2) route.active = false;
}

// order: { load: Menge } oder { unload: true } oder null (keine Anweisung)
export function setOrder(transport, stopIndex, good, order) {
  const orders = transport.route.stops[stopIndex].orders;
  if (order) orders[good] = order;
  else delete orders[good];
}

export function setRouteActive(transport, active) {
  const route = transport.route;
  if (active && (!route || route.stops.length < 2)) return { ok: false, reason: 'Eine Route braucht mindestens zwei Halte' };
  route.active = active;
  route.problem = null;
  return { ok: true };
}

function workAtStop(game, transport, stop) {
  for (const [good, order] of Object.entries(stop.orders)) {
    if (order.unload) unloadGood(game, transport, good, Infinity);
  }
  for (const [good, order] of Object.entries(stop.orders)) {
    const missing = (order.load || 0) - (transport.cargo[good] || 0);
    if (missing > 0) loadGood(game, transport, good, missing);
  }
}

// Ein Schritt für alle Transportmittel mit aktiver Route.
export function updateRoutes(game) {
  for (const transport of game.transports) {
    const route = transport.route;
    if (!route?.active || isMoving(transport)) continue;
    const stop = route.stops[route.index];
    if (dockedAt(game, transport)?.territory.id === stop.territoryId) {
      workAtStop(game, transport, stop);
      route.index = (route.index + 1) % route.stops.length;
      continue;
    }
    const spot = dockSpot(game, stop.territoryId, 'ship', transport);
    const sent = spot && sendTransport(game, transport, spot.x, spot.y);
    if (!sent?.ok || !isMoving(transport)) {
      route.active = false;
      route.problem = `Halt ${territoryById(game, stop.territoryId).name} ist nicht erreichbar`;
    }
  }
}
