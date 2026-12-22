// Handelsrouten: eigene Einträge in game.routes mit Halten und Anweisungen. Zugeteilte Transportmittel
// (transport.routeId) fahren die Halte der Reihe nach ab und laden dort nach Anweisung.
// Halt: { territoryId, orders: { wood: { load: 10 }, clay: { unload: true } } }
import { nearestPassable } from './pathfinding.js';
import { distanceToRect } from './footprint.js';
import { isMoving, passableFor, sendTransport } from './transport.js';
import { dockedAt, loadGood, traderPost, unloadGood } from './trade.js';
import { dockPoints } from './game.js';
import { atMapEdge, edgeSpot, isAway, locationOf, placeStatus, startVoyage } from './voyage.js';
import { isSeaMap, mapById } from './world.js';
import { basePrice, ownerOf } from './rivals.js';
import { traderMarket } from './market.js';

const territoryById = (game, id) => game.world.territories.find((t) => t.id === id);
// Hafen eines Konkurrenten auf dem Gebiet (dort kauft und verkauft eine Route).
const rivalHarbors = (game, territory) =>
  (ownerOf(game, territory)?.buildings || []).filter((b) => b.territoryId === territory.id && game.data.buildingById[b.type].harbor);

// Kann man an diesem Gebiet anlegen? (eigener Hafen oder Anlegestelle, entdeckter Händler, Hafen eines Konkurrenten)
export function canDockAt(game, territoryId) {
  const territory = territoryById(game, territoryId);
  if (territory.offMap) return placeStatus(game, territory).ok; // über den Kartenrand erreichbar
  if (territory.map && game.world.maps && !isSeaMap(mapById(game.world, territory.map))) return false; // Täler erreicht man über ihr Tor
  if (territory.trader) return game.discovered.includes(territoryId);
  if (ownerOf(game, territory)) return game.discovered.includes(territoryId) && rivalHarbors(game, territory).length > 0;
  return dockPoints(game, territoryId).length > 0;
}

// Wasserkachel in Anlegeweite des Hafens, einer Anlegestelle oder des Händlerpostens.
// Mit `from` (z. B. Position des Schiffs) wird der nächstgelegene Anlegepunkt gewählt.
export function dockSpot(game, territoryId, kind = 'ship', from = null) {
  const territory = territoryById(game, territoryId);
  const passable = passableFor(game, kind);
  const range = game.data.rules.dockRange;
  const areas = territory.trader ? [{ ...traderPost(territory), w: 1, h: 1 }] : ownerOf(game, territory) ? rivalHarbors(game, territory) : dockPoints(game, territoryId);
  if (from) areas.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  for (const a of areas) {
    const spot = nearestPassable(passable, Math.floor(a.x + a.w / 2), Math.floor(a.y + a.h / 2), range + 2);
    if (spot && distanceToRect(spot.x, spot.y, a.x, a.y, a.w, a.h) <= range) return spot;
  }
  return null;
}

export const routeById = (game, id) => game.routes.find((r) => r.id === id);
export const shipsOn = (game, route) => game.transports.filter((t) => t.routeId === route.id);

export function createRoute(game) {
  let n = game.routes.length + 1;
  while (game.routes.some((r) => r.name === `Route ${n}`)) n++;
  const route = { id: game.nextId++, name: `Route ${n}`, stops: [], active: false, problem: null };
  game.routes.push(route);
  return route;
}

// Löscht die Route; ihre Schiffe bleiben stehen, wo sie sind.
export function deleteRoute(game, route) {
  for (const t of shipsOn(game, route)) assignTransport(game, t, null);
  game.routes.splice(game.routes.indexOf(route), 1);
}

export function renameRoute(route, name) {
  const clean = String(name).trim().slice(0, 24);
  if (!clean) return { ok: false, reason: 'Der Name darf nicht leer sein' };
  route.name = clean;
  return { ok: true };
}

// Teilt ein Schiff einer Route zu (routeId) oder nimmt es heraus (null). Es beginnt beim ersten Halt.
export function assignTransport(game, transport, routeId) {
  if (routeId !== null && !routeById(game, routeId)) return { ok: false, reason: 'Unbekannte Route' };
  transport.routeId = routeId;
  if (routeId !== null) Object.assign(transport, { escortId: null, patrol: null, chaseId: null, fleetId: null, fleetMove: null }); // Route ersetzt andere Befehle und die Flotte
  transport.routeIndex = 0;
  return { ok: true };
}

export function addStop(game, route, territoryId) {
  if (!canDockAt(game, territoryId)) return { ok: false, reason: 'Dort gibt es keinen Hafen, keine Anlegestelle und keinen Händler' };
  route.stops.push({ territoryId, orders: {} });
  return { ok: true };
}

export function removeStop(game, route, index) {
  route.stops.splice(index, 1);
  for (const t of shipsOn(game, route)) t.routeIndex = 0;
  if (route.stops.length < 2) route.active = false;
}

// Verschiebt einen Halt um `step` (−1 nach oben, +1 nach unten). Die Schiffe fahren danach beim ersten Halt weiter.
export function moveStop(game, route, index, step) {
  const target = index + step;
  if (target < 0 || target >= route.stops.length) return { ok: false, reason: 'Der Halt ist schon am Rand' };
  [route.stops[index], route.stops[target]] = [route.stops[target], route.stops[index]];
  for (const t of shipsOn(game, route)) t.routeIndex = 0;
  return { ok: true };
}

// order: { load: Menge } oder { unload: true } oder null (keine Anweisung)
export function setOrder(route, stopIndex, good, order) {
  const orders = route.stops[stopIndex].orders;
  if (order) orders[good] = order;
  else delete orders[good];
}

export function setRouteActive(route, active) {
  if (active && route.stops.length < 2) return { ok: false, reason: 'Eine Route braucht mindestens zwei Halte' };
  route.active = active;
  route.problem = null;
  return { ok: true };
}

// An einem Tor arbeitet die Route mit dem Lager des Tals dahinter, beim Händler mit dem Markt.
// Am Hafen eines Konkurrenten kauft eine Route nur bis zum Preis, den der Händler verlangt (sonst wäre der Händler billiger).
function tooExpensive(game, dock, good) {
  if (!dock?.rival) return false;
  const trader = game.world.territories.find((t) => t.trader && !t.offMap && t.map === dock.territory.map);
  const fair = (trader && traderMarket(game, trader).sells[good]) ?? basePrice(game, good, dock.territory.map);
  return fair != null && dock.market.sells[good] > fair;
}

function workAtStop(game, transport, stop) {
  const options = { useStore: true };
  for (const [good, order] of Object.entries(stop.orders)) {
    if (order.unload) unloadGood(game, transport, good, Infinity, options);
  }
  const dock = dockedAt(game, transport);
  for (const [good, order] of Object.entries(stop.orders)) {
    if (tooExpensive(game, dock, good)) continue;
    const missing = (order.load || 0) - (transport.cargo[good] || 0);
    if (missing > 0) loadGood(game, transport, good, missing, options);
  }
}

function sail(game, transport, stop) {
  const spot = dockSpot(game, stop.territoryId, 'ship', transport);
  return spot && sendTransport(game, transport, spot.x, spot.y);
}

// Wo liegt ein Halt? Ort ausserhalb der Karte, weitere Seekarte (z. B. Karibik) oder null (Seekarte der Heimat).
export function stopLocation(game, territory) {
  if (territory.offMap) return territory.id;
  const map = territory.map || game.world.regionId || 'home';
  return map === (game.world.regionId || 'home') ? null : map;
}

// Halt auf einer anderen Karte bzw. an einem Ort: zuerst an den Rand fahren, dann über den Rand reisen.
function travel(game, transport, to) {
  if (isAway(transport) || atMapEdge(game, transport)) return startVoyage(game, transport, to);
  const spot = edgeSpot(game, transport);
  return spot && sendTransport(game, transport, spot.x, spot.y);
}

// Ein Schritt für alle Transportmittel auf einer aktiven Route. Jedes Schiff hat seinen eigenen nächsten Halt.
export function updateRoutes(game) {
  for (const transport of game.transports) {
    const route = transport.routeId != null && routeById(game, transport.routeId);
    if (!route?.active || isMoving(transport) || transport.supplying) continue;
    transport.routeIndex %= route.stops.length;
    const stop = route.stops[transport.routeIndex];
    if (dockedAt(game, transport)?.territory.id === stop.territoryId) {
      workAtStop(game, transport, stop);
      transport.routeIndex = (transport.routeIndex + 1) % route.stops.length;
      continue;
    }
    const target = territoryById(game, stop.territoryId);
    const to = stopLocation(game, target);
    const sent = to !== locationOf(game, transport) ? travel(game, transport, to) : sail(game, transport, stop);
    if (!sent?.ok || !isMoving(transport)) {
      route.active = false;
      route.problem = `Halt ${target.name} ist für ${transport.name} nicht erreichbar`;
    }
  }
}

// Waren, die für Anweisungen in Frage kommen: was es irgendwo gibt (Vorrat, Ladung), was freigeschaltete
// Gebäude herstellen oder brauchen, was ein erreichbarer Markt verkauft, und was schon in einer Route steht.
// Waren für die Auswahl in Routen. `known` sammelt über Aufrufe hinweg: Eine Ware bleibt in der
// Liste, auch wenn ihr Bestand wieder unter 1 fällt; so verschiebt sich die Liste nicht beim Anklicken.
export function routeGoods(game, known = new Set()) {
  const ids = known;
  const add = (goods) => Object.keys(goods || {}).forEach((id) => id !== 'coins' && ids.add(id));
  for (const stock of Object.values(game.stock)) for (const [id, n] of Object.entries(stock)) if (n >= 1) ids.add(id);
  for (const t of game.transports) for (const [id, n] of Object.entries(t.cargo || {})) if (n >= 1) ids.add(id);
  for (const type of game.data.buildings) {
    if (type.unlock && !game.unlocked.includes(type.id)) continue;
    add(type.production?.inputs);
    add(type.production?.outputs);
    add(type.cost);
  }
  for (const territory of game.world.territories) {
    if (territory.trader && canDockAt(game, territory.id)) add(territory.trader.sells);
  }
  for (const route of game.routes) for (const stop of route.stops) add(stop.orders);
  return game.data.goods.filter((g) => ids.has(g.id));
}
