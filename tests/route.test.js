import test from 'node:test';
import assert from 'node:assert/strict';
import { demolish, placeBuilding, setPaused, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { sendTransport } from '../src/core/transport.js';
import { loadGood, setReserve } from '../src/core/trade.js';
import { addStop, assignTransport, createRoute, deleteRoute, routeGoods, moveStop, removeStop, setOrder, setRouteActive } from '../src/core/route.js';
import { cancelOrder, orderTransport } from '../src/core/shipyard.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeArchipelago } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  const events = { built: [] };
  for (let t = 0; t < seconds; t += 0.5) events.built.push(...simulate(game, 0.5).built);
  return events;
};

// Startinsel 'test' und besiedelte zweite Insel
function settledArchipelago(second) {
  const game = startGame(makeArchipelago(second), data);
  const boat = game.transports[0];
  loadGood(game, boat, 'wood', 10);
  sendTransport(game, boat, 27, 0);
  run(game, 60);
  if (!second?.owner) assert.ok(placeBuilding(game, 'harbor', 26, 3).ok);
  return { game, boat };
}

// Route Startinsel → zweite Insel mit Holz, dem Schiff zugeteilt und gestartet.
function woodRoute(game, ship) {
  const route = createRoute(game);
  addStop(game, route, 'test');
  addStop(game, route, 'zweite');
  setOrder(route, 0, 'wood', { load: 10 });
  setOrder(route, 1, 'wood', { unload: true });
  assert.ok(setRouteActive(route, true).ok);
  assignTransport(game, ship, route.id);
  return route;
}

test('Route braucht mindestens zwei Halte mit Hafen oder Händler', () => {
  const game = startGame(makeArchipelago(), data);
  const route = createRoute(game);
  assert.equal(addStop(game, route, 'zweite').ok, false, 'dort gibt es noch keinen Hafen');
  addStop(game, route, 'test');
  assert.equal(setRouteActive(route, true).ok, false);
});

test('Route bringt Holz von der Startinsel zur zweiten Insel, immer wieder', () => {
  const { game, boat } = settledArchipelago();
  game.stock.test.wood = 50;
  const route = woodRoute(game, boat);
  run(game, 150);
  assert.ok(game.stock.zweite.wood >= 20, `angekommen: ${game.stock.zweite.wood}`);
  assert.ok(route.active);
});

test('Route zum Händler verkauft automatisch', () => {
  const game = startGame(makeArchipelago({ owner: 'trader', trader: { name: 'H', sells: {}, buys: { fish: 4 } } }), data);
  const boat = game.transports[0];
  game.discovered.push('zweite');
  game.stock.test.fish = 40;
  const route = createRoute(game);
  addStop(game, route, 'test');
  addStop(game, route, 'zweite');
  setOrder(route, 0, 'fish', { load: 20 });
  setOrder(route, 1, 'fish', { unload: true });
  setRouteActive(route, true);
  assignTransport(game, boat, route.id);
  const coins = game.coins;
  run(game, 60);
  assert.ok(game.coins > coins, 'Fisch verkauft');
});

test('Halt entfernen: unter zwei Halten stoppt die Route', () => {
  const { game, boat } = settledArchipelago();
  const route = woodRoute(game, boat);
  removeStop(game, route, 1);
  assert.equal(route.active, false);
});

test('Routen werden gespeichert und laufen nach dem Laden weiter', () => {
  const { game, boat } = settledArchipelago();
  game.stock.test.wood = 50;
  woodRoute(game, boat);
  run(game, 20);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  run(game, 100);
  run(loaded, 100);
  assert.deepEqual(serialize(loaded), serialize(game));
});

test('Werft: ab 100 Einwohnern, baut ein Handelsschiff aus dem Inselvorrat', () => {
  const game = startGame(makeArchipelago(), data);
  assert.match(placeBuilding(game, 'shipyard', 4, 2).reason, /braucht Forschung «Schiffbau»/);
  game.unlocked.push('shipyard');
  game.researched.push('shipbuilding');
  Object.assign(game.stock.test, { wood: 50, boards: 40 });
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  assert.ok(shipyard, 'Werft an der Küste neben dem Hafen');
  assert.ok(orderTransport(game, shipyard, 'merchant_ship').ok);
  assert.equal(orderTransport(game, shipyard, 'merchant_ship').reason, 'Baumaterial fehlt', 'Warteliste nur mit Material');
  const { built } = run(game, 181);
  assert.equal(built.length, 1);
  assert.equal(game.transports.length, 2);
  assert.equal(game.transports[1].type, 'merchant_ship');
  assert.equal(game.tileAt(Math.floor(game.transports[1].x), Math.floor(game.transports[1].y)).terrain, 'sea');
});

test('Werft: Warteliste wird der Reihe nach gebaut, Abbrechen und Abreissen erstatten alles', () => {
  const game = startGame(makeArchipelago(), data);
  game.unlocked.push('shipyard');
  game.researched.push('shipbuilding');
  game.coins = 10000;
  Object.assign(game.stock.test, { wood: 500, boards: 500 });
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  const stock = game.stock.test;
  assert.deepEqual(orderTransport(game, shipyard, 'small_merchant'), { ok: true, queued: false });
  assert.deepEqual(orderTransport(game, shipyard, 'merchant_ship'), { ok: true, queued: true });
  assert.deepEqual(orderTransport(game, shipyard, 'small_merchant'), { ok: true, queued: true });
  assert.deepEqual(shipyard.queue, ['merchant_ship', 'small_merchant']);
  const max = data.rules.shipyardQueue;
  for (let i = 2; i < max; i++) orderTransport(game, shipyard, 'small_merchant');
  assert.match(orderTransport(game, shipyard, 'small_merchant').reason, /Warteliste voll/);
  // Zweiten Platz abbrechen: Kosten zurück
  const before = { coins: game.coins, wood: stock.wood };
  assert.ok(cancelOrder(game, shipyard, 1).ok);
  assert.equal(game.coins - before.coins, data.transportById.small_merchant.cost.coins);
  assert.equal(stock.wood - before.wood, data.transportById.small_merchant.cost.wood);
  shipyard.queue = ['merchant_ship'];
  const { built } = run(game, 121);
  assert.deepEqual(built.map((t) => t.type), ['small_merchant']);
  assert.equal(shipyard.order.type, 'merchant_ship', 'nächster Auftrag beginnt sofort');
  assert.deepEqual(shipyard.queue, []);
  // Spielstand behält die Warteliste
  orderTransport(game, shipyard, 'small_merchant');
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.deepEqual(loaded.buildings.find((b) => b.id === shipyard.id).queue, ['small_merchant']);
  // Abreissen erstattet laufenden Bau und Warteliste ganz
  const coins = game.coins;
  assert.ok(demolish(game, 4, 2).ok);
  const refund = data.transportById.merchant_ship.cost.coins + data.transportById.small_merchant.cost.coins;
  assert.ok(game.coins - coins >= refund);
});

test('Werft ohne Baumaterial baut nicht', () => {
  const game = startGame(makeArchipelago(), data);
  game.unlocked.push('shipyard');
  game.researched.push('shipbuilding');
  Object.assign(game.stock.test, { wood: 50, boards: 10 });
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  assert.equal(orderTransport(game, shipyard, 'merchant_ship').reason, 'Baumaterial fehlt');
});

test('Stillgelegte Werft baut nicht weiter', () => {
  const game = startGame(makeArchipelago(), data);
  game.unlocked.push('shipyard');
  game.researched.push('shipbuilding');
  Object.assign(game.stock.test, { wood: 50, boards: 40 });
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  orderTransport(game, shipyard, 'merchant_ship');
  run(game, 90);
  assert.ok(setPaused(game, shipyard, true).ok);
  const { built } = run(game, 180);
  assert.equal(built.length, 0);
  assert.ok(Math.abs(shipyard.order.progress - 0.5) < 0.01);
});

test('Schiffe haben Namen; ein neues Schiff bekommt den nächsten freien', () => {
  const game = startGame(makeArchipelago(), data);
  assert.equal(game.transports[0].name, data.shipNames[0]);
  game.unlocked.push('shipyard');
  game.researched.push('shipbuilding');
  Object.assign(game.stock.test, { wood: 50, boards: 40 });
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  orderTransport(game, shipyard, 'merchant_ship');
  run(game, 181);
  assert.equal(game.transports[1].name, data.shipNames[1]);
});

test('Zwei Schiffe auf einer Route; Route löschen gibt die Schiffe frei', () => {
  const { game, boat } = settledArchipelago();
  game.stock.test.wood = 50;
  game.unlocked.push('shipyard');
  game.researched.push('shipbuilding');
  Object.assign(game.stock.test, { boards: 40 });
  game.coins = 5000;
  const placed = placeBuilding(game, 'shipyard', 4, 2);
  assert.ok(placed.ok, placed.reason);
  const shipyard = placed.building;
  const ordered = orderTransport(game, shipyard, 'merchant_ship');
  assert.ok(ordered.ok, ordered.reason);
  run(game, 181);
  const ship = game.transports[1];
  const route = woodRoute(game, boat);
  assignTransport(game, ship, route.id);
  game.stock.test.wood = 50;
  run(game, 150);
  assert.ok(game.stock.zweite.wood >= 30, `angekommen: ${game.stock.zweite.wood}`);
  deleteRoute(game, route);
  assert.equal(game.routes.length, 0);
  assert.equal(boat.routeId, null);
  assert.equal(ship.routeId, null);
});

test('Halte lassen sich verschieben', () => {
  const { game, boat } = settledArchipelago();
  const route = woodRoute(game, boat);
  boat.routeIndex = 1;
  assert.ok(moveStop(game, route, 0, 1).ok);
  assert.deepEqual(route.stops.map((s) => s.territoryId), ['zweite', 'test']);
  assert.equal(boat.routeIndex, 0);
  assert.equal(moveStop(game, route, 0, -1).ok, false);
});

test('Mindestbestand: Schiffe laden nur, was darüber liegt; gilt auch für Routen', () => {
  const { game, boat } = settledArchipelago();
  game.stock.test.wood = 25;
  setReserve(game, 'test', 'wood', 20);
  const route = woodRoute(game, boat);
  run(game, 150);
  assert.ok(game.stock.test.wood >= 20, `Startinsel: ${game.stock.test.wood}`);
  assert.equal(game.stock.zweite.wood, 5);
  deleteRoute(game, route);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.equal(loaded.reserves.test.wood, 20);
});

test('Routen bieten nur bekannte Waren an', () => {
  const game = startGame(makeArchipelago(), data);
  const ids = () => routeGoods(game).map((g) => g.id);
  assert.ok(ids().includes('wood'), 'Holz im Vorrat');
  assert.ok(ids().includes('fish'), 'Fisch: Fischer ist frei');
  assert.ok(!ids().includes('reinforced_concrete') && !ids().includes('glasses'), 'späte Waren fehlen');
  const route = createRoute(game);
  addStop(game, route, 'test');
  setOrder(route, 0, 'glasses', { load: 5 });
  assert.ok(ids().includes('glasses'), 'Waren aus bestehenden Anweisungen bleiben');
});

test('Warenliste der Routen bleibt stabil, wenn ein Bestand unter 1 fällt', () => {
  const game = startGame(makeArchipelago(), data);
  const known = new Set();
  game.stock.test.glasses = 3;
  const before = routeGoods(game, known).map((g) => g.id);
  assert.ok(before.includes('glasses'));
  game.stock.test.glasses = 0;
  assert.deepEqual(routeGoods(game, known).map((g) => g.id), before);
  assert.ok(!routeGoods(game).some((g) => g.id === 'glasses'), 'ohne Gedächtnis fällt die Ware weg');
});

test('Schiffsarten werden per Forschung frei; die Werft baut gesperrte nicht', () => {
  const game = startGame(makeArchipelago(), data);
  game.unlocked.push('shipyard');
  Object.assign(game.stock.test, { wood: 50, boards: 60, tools: 20, steel: 20, steam_engine: 2 });
  game.coins = 5000;
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  assert.match(orderTransport(game, shipyard, 'small_merchant').reason, /braucht Forschung «Schiffbau»/);
  game.researched.push('shipbuilding');
  assert.match(orderTransport(game, shipyard, 'large_merchant').reason, /braucht Forschung «Bergbau»/);
  assert.match(orderTransport(game, shipyard, 'steamship').reason, /braucht Forschung «Dampfkraft»/);
  assert.ok(orderTransport(game, shipyard, 'small_merchant').ok);
  run(game, data.transportById.small_merchant.buildTime + 1);
  assert.equal(game.transports[1].type, 'small_merchant');
});
