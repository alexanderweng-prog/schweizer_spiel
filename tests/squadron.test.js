import test from 'node:test';
import assert from 'node:assert/strict';
import { startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { addTransport, isMoving } from '../src/core/transport.js';
import { chaseWithFleet, createFleet, fleetMembers, leaveFleet, sendFleet } from '../src/core/squadron.js';
import { addPatrolPoint } from '../src/core/fleet.js';
import { assignTransport, createRoute } from '../src/core/route.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeArchipelago } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};

function pirateAt(game, x, y) {
  const type = data.transportById.pirate_ship;
  const pirate = { id: game.nextId++, type: type.id, name: type.name, x, y, path: [], cargo: {}, hull: type.hull, reload: 0, spawnedAt: game.time, targetId: null, retargetAt: 1e9, seen: false };
  game.pirates.push(pirate);
  return pirate;
}

test('Flotte bilden: Name, gespeichert, löst sich auf, wenn leer', () => {
  const game = startGame(makeArchipelago(), data);
  const a = addTransport(game, 'merchant_ship', 16, 0);
  const b = addTransport(game, 'boat', 17, 0);
  assert.equal(createFleet(game, []).ok, false);
  const { fleet } = createFleet(game, [a, b]);
  assert.equal(fleet.name, 'Flotte 1');
  assert.deepEqual(fleetMembers(game, a), [a, b]);
  const loaded = deserialize(serialize(game), data, makeArchipelago());
  assert.equal(loaded.fleets[0].name, 'Flotte 1');
  assert.equal(loaded.transports.find((t) => t.name === a.name).fleetId, fleet.id);
  leaveFleet(game, a);
  assert.equal(game.fleets.length, 1, 'ein Schiff bleibt Flotte');
  leaveFleet(game, b);
  assert.equal(game.fleets.length, 0, 'leer löst sich die Flotte auf');
});

test('Gemeinsam fahren: alle fahren los, im Tempo des langsamsten', () => {
  const game = startGame(makeArchipelago(), data);
  const fast = addTransport(game, 'merchant_ship', 16, 0);
  const slow = addTransport(game, 'boat', 16, 1);
  createFleet(game, [fast, slow]);
  assert.ok(sendFleet(game, fast, 30, 1).ok);
  assert.ok(isMoving(fast) && isMoving(slow));
  run(game, 1);
  assert.ok(Math.abs((fast.x - 16) - (slow.x - 16)) < 0.6, `zusammen: ${fast.x} / ${slow.x}`);
  assert.ok(fast.x - 16 < data.transportById.merchant_ship.speed * 0.9, 'das schnelle Schiff wartet');
});

test('Route nimmt Schiffe aus der Flotte; leer löst sie sich auf', () => {
  const game = startGame(makeArchipelago(), data);
  const a = addTransport(game, 'merchant_ship', 16, 0);
  const b = addTransport(game, 'boat', 17, 0);
  createFleet(game, [a, b]);
  const route = createRoute(game);
  assignTransport(game, a, route.id);
  assert.equal(a.fleetId, null);
  assignTransport(game, b, route.id);
  run(game, 0.5);
  assert.equal(game.fleets.length, 0);
});

test('Gemeinsam kämpfen: alle Kriegsschiffe der Flotte verfolgen denselben Piraten', () => {
  const game = startGame(makeArchipelago(), data);
  const a = addTransport(game, 'warship', 16, 0);
  const b = addTransport(game, 'warship', 17, 0);
  const trader = addTransport(game, 'merchant_ship', 18, 0);
  createFleet(game, [a, b, trader]);
  const pirate = pirateAt(game, 30.5, 0.5);
  assert.equal(chaseWithFleet(game, a, pirate).count, 2);
  assert.equal(b.chaseId, pirate.id);
  assert.equal(trader.chaseId ?? null, null, 'Handelsschiffe kämpfen nicht');
});

test('Greift ein Schiff der Flotte an, schliessen sich die anderen an; Patrouille führt ein Schiff', () => {
  const game = startGame(makeArchipelago(), data);
  const a = addTransport(game, 'warship', 16, 0);
  const b = addTransport(game, 'warship', 17, 0);
  createFleet(game, [a, b]);
  assert.ok(addPatrolPoint(game, a, { x: 30, y: 1 }).ok);
  assert.equal(b.escortId, a.id, 'das zweite Schiff folgt dem Führungsschiff');
  const pirate = pirateAt(game, 30.5, 0.5);
  a.chaseId = pirate.id;
  run(game, 0.5);
  assert.equal(b.chaseId, pirate.id);
});
