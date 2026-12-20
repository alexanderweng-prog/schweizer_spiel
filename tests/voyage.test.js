import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { dockedAt } from '../src/core/trade.js';
import { atMapEdge, edgeSpot, startVoyage } from '../src/core/voyage.js';
import { addStop, assignTransport, canDockAt, createRoute, setOrder, setRouteActive } from '../src/core/route.js';
import { isMoving, sendTransport } from '../src/core/transport.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';

const data = loadData();
const TRAVEL = data.region.territories.find((t) => t.id === 'rhine_gate').travelTime;
const run = (game, seconds, step = 0.5) => {
  for (let t = 0; t < seconds; t += step) simulate(game, step);
};
// Boot an die nächste Stelle des Kartenrands setzen (ohne Fahrt).
function toEdge(game) {
  const boat = game.transports[0];
  const spot = edgeSpot(game, boat);
  Object.assign(boat, { x: spot.x + 0.5, y: spot.y + 0.5, path: [] });
  return boat;
}

test('Das Rheintor liegt nicht auf der Seekarte', () => {
  const game = createGame('rand', data);
  const gate = game.world.territories.find((t) => t.id === 'rhine_gate');
  assert.ok(gate.offMap);
  assert.equal(gate.width, 0);
  for (const t of game.world.territories) {
    if (!t.offMap) assert.notEqual(game.tileAt(t.x, t.y)?.territory?.id, 'rhine_gate');
  }
});

test('Reise zum Rheintor: nur vom Kartenrand und erst nach der Forschung', () => {
  const game = createGame('rand', data);
  const boat = game.transports[0];
  assert.match(startVoyage(game, boat, 'rhine_gate').reason, /Fahrt in die Schweiz/);
  assert.ok(!canDockAt(game, 'rhine_gate'));
  game.researched.push('swiss_trade');
  assert.ok(canDockAt(game, 'rhine_gate'));
  assert.ok(!atMapEdge(game, boat), 'Start liegt nicht am Rand');
  assert.match(startVoyage(game, boat, 'rhine_gate').reason, /Rand/);
  toEdge(game);
  assert.ok(atMapEdge(game, boat));
  const { x, y } = boat;
  assert.ok(startVoyage(game, boat, 'rhine_gate').ok);
  assert.ok(isMoving(boat));
  assert.equal(dockedAt(game, boat), null, 'unterwegs liegt es nirgends an');
  run(game, TRAVEL - 1);
  assert.ok(!game.discovered.includes('rhine_gate'), 'noch unterwegs');
  const found = [];
  for (let t = 0; t < 2; t += 0.5) found.push(...simulate(game, 0.5).discovered.map((d) => d.id));
  assert.equal(boat.away, 'rhine_gate');
  assert.ok(found.includes('rhine_gate') && found.includes('deutschschweiz'), 'Tor und Tal werden entdeckt');
  assert.ok(game.buildings.some((b) => b.type === 'trading_post'), 'Handelsposten steht');
  const dock = dockedAt(game, boat);
  assert.ok(dock.trader);
  assert.equal(dock.store.id, 'deutschschweiz');
  assert.ok(!sendTransport(game, boat, 10, 10).ok, 'auf der Seekarte nicht steuerbar');

  assert.ok(startVoyage(game, boat, null).ok, 'zurück aufs Meer');
  run(game, TRAVEL + 1);
  assert.equal(boat.away, undefined);
  assert.deepEqual([boat.x, boat.y], [x, y], 'kommt dort an, wo es die Karte verlassen hat');
});

test('Route mit Halt am Rheintor: Schiff fährt selbst über den Rand und zurück', () => {
  const game = createGame('rand', data);
  game.researched.push('swiss_trade');
  const harbor = game.buildings.find((b) => b.type === 'harbor');
  const home = harbor.territoryId;
  game.stock[home].wood = 30;
  game.coins = 10000;
  const route = createRoute(game);
  assert.ok(addStop(game, route, home).ok);
  assert.ok(addStop(game, route, 'rhine_gate').ok);
  setOrder(route, 0, 'wood', { load: 10 });
  setOrder(route, 1, 'salt', { load: 5 });
  setOrder(route, 1, 'wood', { unload: true });
  const boat = game.transports[0];
  assignTransport(game, boat, route.id);
  assert.ok(setRouteActive(route, true).ok);
  let reached = false;
  for (let t = 0; t < 600 && !reached; t += 0.5) {
    simulate(game, 0.5);
    reached = boat.routeIndex === 0 && boat.cargo.salt > 0;
  }
  assert.ok(!route.problem, route.problem);
  assert.ok(reached, 'Salz gekauft, Route geht weiter');
  simulate(game, 0.5);
  assert.equal(boat.voyage?.to, null, 'auf dem Rückweg aufs Meer');
  assert.ok(game.discovered.includes('deutschschweiz'));
});

test('Reise wird gespeichert', () => {
  const game = createGame('rand', data);
  game.researched.push('swiss_trade');
  const boat = toEdge(game);
  startVoyage(game, boat, 'rhine_gate');
  run(game, 10);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data);
  assert.equal(loaded.transports[0].voyage.to, 'rhine_gate');
  assert.ok(Math.abs(loaded.transports[0].voyage.left - (TRAVEL - 10)) < 1e-6);
});

test('Spielstände der alten, kleineren Karten (Version 15 und älter) werden abgelehnt', () => {
  const game = createGame('rand', data);
  const old = JSON.parse(JSON.stringify(serialize(game)));
  old.version = 15;
  assert.throws(() => deserialize(old, data), /alten, kleineren Karten/);
  const fresh = deserialize(JSON.parse(JSON.stringify(serialize(game))), data);
  assert.equal(fresh.transports.length, game.transports.length);
});
