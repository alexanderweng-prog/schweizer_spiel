import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.25) simulate(game, 0.25);
};
const roundTrip = (game, world) => deserialize(JSON.parse(JSON.stringify(serialize(game))), data, world);

function playedGame() {
  const world = makeWorld();
  const game = startGame(world, data);
  for (let x = 2; x <= 16; x++) placeBuilding(game, 'road', x, 4);
  const plan = [['fisher', 4, 2], ['woodcutter', 4, 5], ['potato_farm', 11, 5], ['distillery', 7, 2, true], ['house', 10, 2], ['house', 12, 2]];
  for (const [type, x, y, rotated] of plan) assert.ok(placeBuilding(game, type, x, y, rotated).ok, type);
  run(game, 95);
  return { game, world };
}

test('ein geladener Spielstand entspricht dem gespeicherten', () => {
  const { game, world } = playedGame();
  const loaded = roundTrip(game, world);
  assert.deepEqual(serialize(loaded), serialize(game));
  assert.equal(loaded.buildings.filter((b) => b.connected).length, game.buildings.filter((b) => b.connected).length);
});

test('nach dem Laden läuft das Spiel genau gleich weiter', () => {
  const { game, world } = playedGame();
  const loaded = roundTrip(game, world);
  run(game, 120);
  run(loaded, 120);
  assert.deepEqual(serialize(loaded), serialize(game));
});

test('die Karte wird beim Laden aus dem Seed neu erzeugt', () => {
  const game = createGame('speichertest', data);
  const loaded = deserialize(serialize(game), data);
  assert.deepEqual(loaded.world.territories[0].terrain, game.world.territories[0].terrain);
  assert.equal(loaded.buildings.length, 1);
});

test('der Spielstand ist klein, weil die Karte nicht gespeichert wird', () => {
  const { game } = playedGame();
  assert.ok(JSON.stringify(serialize(game)).length < 5000);
});

test('falsche Version oder unbekanntes Gebäude ergeben einen verständlichen Fehler', () => {
  const { game, world } = playedGame();
  const save = serialize(game);
  assert.throws(() => deserialize({ ...save, version: 999 }, data, world), /Spielversion/);
  save.buildings[0].type = 'gibtsnicht';
  assert.throws(() => deserialize(save, data, world), /Unbekanntes Gebäude/);
});

test('neue Gebäude einer schon erforschten Forschung sind nach dem Laden frei', () => {
  const { game, world } = playedGame();
  game.researched.push('bricks');
  game.unlocked.push('clay_pit', 'brickworks'); // Spielstand von vor der Kirche
  const loaded = roundTrip(game, world);
  assert.ok(loaded.unlocked.includes('church'));
  assert.ok(!loaded.unlocked.includes('tavern'), 'Brauwesen ist noch nicht erforscht');
});
