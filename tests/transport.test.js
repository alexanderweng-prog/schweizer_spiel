import test from 'node:test';
import assert from 'node:assert/strict';
import { findPath, nearestPassable } from '../src/core/pathfinding.js';
import { createGame, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { isMoving, passableFor, sendTransport } from '../src/core/transport.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();

// Raster aus Zeichen: # gesperrt, alles andere frei
function grid(rows) {
  return { width: rows[0].length, height: rows.length, passable: (x, y) => rows[y]?.[x] !== undefined && rows[y][x] !== '#' };
}

test('findPath umfährt Hindernisse', () => {
  const g = grid(['.....', '.###.', '.....']);
  const path = findPath(g.width, g.height, g.passable, { x: 0, y: 1 }, { x: 4, y: 1 });
  assert.deepEqual(path.at(-1), { x: 4, y: 1 });
  assert.ok(path.every((p) => g.passable(p.x, p.y)));
});

test('findPath schneidet keine Landecken diagonal ab', () => {
  const g = grid(['.#', '#.']);
  assert.equal(findPath(g.width, g.height, g.passable, { x: 0, y: 0 }, { x: 1, y: 1 }), null);
});

test('findPath gibt null zurück, wenn das Ziel unerreichbar ist', () => {
  const g = grid(['..#..', '..#..']);
  assert.equal(findPath(g.width, g.height, g.passable, { x: 0, y: 0 }, { x: 4, y: 0 }), null);
});

test('nearestPassable findet die nächste freie Kachel', () => {
  const g = grid(['###', '##.', '###']);
  assert.deepEqual(nearestPassable(g.passable, 0, 0), { x: 2, y: 1 });
});

test('zum Start gibt es ein Boot auf dem Meer nahe dem Lager', () => {
  const game = startGame(makeWorld(), data);
  assert.equal(game.transports.length, 1);
  const boat = game.transports[0];
  assert.equal(boat.type, 'boat');
  assert.equal(game.tileAt(Math.floor(boat.x), Math.floor(boat.y)).terrain, 'sea');
  assert.ok(Math.hypot(boat.x - 3, boat.y - 3) < 4);
});

test('ein Boot fährt zum Ziel und hält dort an', () => {
  const game = startGame(makeWorld(), data);
  const boat = game.transports[0];
  assert.ok(sendTransport(game, boat, 18, 10).ok);
  assert.ok(isMoving(boat));
  for (let t = 0; t < 30; t += 0.25) simulate(game, 0.25);
  assert.equal(isMoving(boat), false);
  assert.deepEqual([boat.x, boat.y], [18.5, 10.5]);
});

test('Ziel an Land: das Boot fährt an die nächste Wasserkachel', () => {
  const game = startGame(makeWorld(), data);
  const boat = game.transports[0];
  assert.ok(sendTransport(game, boat, 17, 5).ok); // Küste
  assert.ok(passableFor(game, 'ship')(boat.path.at(-1).x, boat.path.at(-1).y));
});

test('Klick mitten aufs Land: das Boot fährt an die nächste Küste', () => {
  const game = startGame(makeWorld(), data);
  const boat = game.transports[0];
  assert.ok(sendTransport(game, boat, 9, 6).ok);
  assert.equal(game.tileAt(boat.path.at(-1).x, boat.path.at(-1).y).terrain, 'sea');
});

test('Inseln werden entdeckt, wenn ein Schiff in Sichtweite kommt', () => {
  const game = createGame('entdecken', data);
  assert.deepEqual(game.discovered, ['start']);
  const clay = game.world.territories.find((t) => t.id === 'clay');
  const boat = game.transports[0];
  assert.ok(sendTransport(game, boat, clay.x + clay.width + 2, clay.y + clay.height + 2).ok);
  const found = [];
  for (let t = 0; t < 200 && isMoving(boat); t += 0.5) found.push(...simulate(game, 0.5).discovered);
  assert.ok(game.discovered.includes('clay'));
  assert.ok(found.some((t) => t.id === 'clay'), 'Entdeckung wird als Ereignis gemeldet');
  assert.ok(!game.discovered.includes('trader'));
});

test('Schiffe und Entdeckungen werden gespeichert', () => {
  const game = startGame(makeWorld(), data);
  sendTransport(game, game.transports[0], 18, 10);
  simulate(game, 1);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.deepEqual(loaded.transports, game.transports);
  assert.deepEqual(loaded.discovered, game.discovered);
});

test('Dampfschiff verbraucht Kohle aus der Ladung; ohne Kohle fährt es langsamer', async () => {
  const { addTransport, speedOf, updateTransports } = await import('../src/core/transport.js');
  const game = startGame(makeWorld(), data);
  const type = data.transportById.steamship;
  const ship = addTransport(game, 'steamship', 10, 0);
  ship.cargo.coal = 1;
  // Fährt «auf der Stelle»: vor jedem Schritt ein Fahrziel auf der eigenen Kachel.
  const sail = (seconds) => {
    ship.path = [{ x: Math.floor(ship.x), y: Math.floor(ship.y) }];
    updateTransports(game, seconds);
  };
  assert.equal(speedOf(game, ship), type.speed);
  sail(1);
  assert.equal(ship.cargo.coal, undefined, 'eine Kohle verfeuert');
  assert.equal(ship.steam, type.fuel.secondsPerUnit - 1);
  sail(type.fuel.secondsPerUnit);
  assert.equal(speedOf(game, ship), type.fuel.withoutSpeed, 'Kohle aufgebraucht: nur Segel');
  ship.path = [];
  ship.cargo.coal = 2;
  updateTransports(game, 10);
  assert.equal(ship.cargo.coal, 2, 'im Stand wird nichts verbraucht');
});
