import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, setPaused, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { sendTransport } from '../src/core/transport.js';
import { loadGood } from '../src/core/trade.js';
import { addStop, removeStop, setOrder, setRouteActive } from '../src/core/route.js';
import { orderTransport } from '../src/core/shipyard.js';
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
  if (!second?.owner) assert.ok(placeBuilding(game, 'warehouse', 26, 3).ok);
  return { game, boat };
}

test('Route braucht mindestens zwei Halte mit Lager oder Händler', () => {
  const game = startGame(makeArchipelago(), data);
  const boat = game.transports[0];
  assert.equal(addStop(game, boat, 'zweite').ok, false, 'dort gibt es noch kein Lager');
  addStop(game, boat, 'test');
  assert.equal(setRouteActive(boat, true).ok, false);
});

test('Route bringt Holz von der Startinsel zur zweiten Insel, immer wieder', () => {
  const { game, boat } = settledArchipelago();
  game.stock.test.wood = 50;
  addStop(game, boat, 'test');
  addStop(game, boat, 'zweite');
  setOrder(boat, 0, 'wood', { load: 10 });
  setOrder(boat, 1, 'wood', { unload: true });
  assert.ok(setRouteActive(boat, true).ok);
  run(game, 150);
  assert.ok(game.stock.zweite.wood >= 20, `angekommen: ${game.stock.zweite.wood}`);
  assert.ok(boat.route.active);
});

test('Route zum Händler verkauft automatisch', () => {
  const game = startGame(makeArchipelago({ owner: 'trader', trader: { name: 'H', sells: {}, buys: { fish: 4 } } }), data);
  const boat = game.transports[0];
  game.discovered.push('zweite');
  game.stock.test.fish = 40;
  addStop(game, boat, 'test');
  addStop(game, boat, 'zweite');
  setOrder(boat, 0, 'fish', { load: 20 });
  setOrder(boat, 1, 'fish', { unload: true });
  setRouteActive(boat, true);
  const coins = game.coins;
  run(game, 60);
  assert.ok(game.coins > coins, 'Fisch verkauft');
});

test('Halt entfernen: unter zwei Halten stoppt die Route', () => {
  const { game, boat } = settledArchipelago();
  addStop(game, boat, 'test');
  addStop(game, boat, 'zweite');
  setRouteActive(boat, true);
  removeStop(boat, 1);
  assert.equal(boat.route.active, false);
});

test('Routen werden gespeichert und laufen nach dem Laden weiter', () => {
  const { game, boat } = settledArchipelago();
  game.stock.test.wood = 50;
  addStop(game, boat, 'test');
  addStop(game, boat, 'zweite');
  setOrder(boat, 0, 'wood', { load: 10 });
  setOrder(boat, 1, 'wood', { unload: true });
  setRouteActive(boat, true);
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
  Object.assign(game.stock.test, { wood: 50, boards: 40 });
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  assert.ok(shipyard, 'Werft an der Küste neben dem Lager');
  assert.ok(orderTransport(game, shipyard, 'merchant_ship').ok);
  assert.equal(orderTransport(game, shipyard, 'merchant_ship').reason, 'Die Werft baut bereits');
  const { built } = run(game, 61);
  assert.equal(built.length, 1);
  assert.equal(game.transports.length, 2);
  assert.equal(game.transports[1].type, 'merchant_ship');
  assert.equal(game.tileAt(Math.floor(game.transports[1].x), Math.floor(game.transports[1].y)).terrain, 'sea');
});

test('Werft ohne Baumaterial baut nicht', () => {
  const game = startGame(makeArchipelago(), data);
  game.unlocked.push('shipyard');
  Object.assign(game.stock.test, { wood: 50, boards: 10 });
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  assert.equal(orderTransport(game, shipyard, 'merchant_ship').reason, 'Baumaterial fehlt');
});

test('Stillgelegte Werft baut nicht weiter', () => {
  const game = startGame(makeArchipelago(), data);
  game.unlocked.push('shipyard');
  Object.assign(game.stock.test, { wood: 50, boards: 40 });
  const shipyard = placeBuilding(game, 'shipyard', 4, 2).building;
  orderTransport(game, shipyard, 'merchant_ship');
  run(game, 30);
  assert.ok(setPaused(game, shipyard, true).ok);
  const { built } = run(game, 60);
  assert.equal(built.length, 0);
  assert.ok(Math.abs(shipyard.order.progress - 0.5) < 0.01);
});
