import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { checkUnlocks, totalResidents } from '../src/core/progress.js';
import { upgradeHouse } from '../src/core/population.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const STAGE3 = ['clay_pit', 'brickworks', 'sawmill'];
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};
const build = (game, type, x, y, rotated = false) => {
  const result = placeBuilding(game, type, x, y, rotated);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  return result.building;
};
function unlockedGame() {
  const game = startGame(makeWorld(), data);
  game.unlocked.push(...STAGE3);
  return game;
}

test('Lehmgrube, Ziegelei und Sägewerk sind zu Beginn gesperrt', () => {
  const game = startGame(makeWorld(), data);
  for (const id of STAGE3) assert.match(canPlace(game, id, 4, 2).reason, /freigeschaltet ab 50 Einwohnern/);
});

test('ab 50 Einwohnern werden sie freigeschaltet und bleiben es', () => {
  const game = startGame(makeWorld(), data);
  const house = build(game, 'house', 4, 2);
  house.residents = 49;
  assert.deepEqual(checkUnlocks(game), []);
  house.residents = 50;
  assert.deepEqual(simulate(game, 0.25).unlocked.map((t) => t.id), STAGE3);
  assert.equal(canPlace(game, 'sawmill', 6, 2).ok, true);

  house.residents = 2;
  run(game, 1);
  assert.equal(canPlace(game, 'sawmill', 6, 2).ok, true, 'bleibt freigeschaltet');
  assert.ok(totalResidents(game) < 50);
});

test('Freischaltungen werden gespeichert', () => {
  const game = unlockedGame();
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.deepEqual(loaded.unlocked, STAGE3);
});

test('Lehmgrube braucht Lehm in Reichweite', () => {
  const game = unlockedGame();
  assert.equal(canPlace(game, 'clay_pit', 12, 2).ok, false);
  assert.equal(canPlace(game, 'clay_pit', 3, 8).efficiency, 1);
});

test('Sägewerk macht aus Holz Bretter, Ziegelei aus Lehm Ziegel', () => {
  const game = unlockedGame();
  build(game, 'sawmill', 4, 2); // direkt am Lager
  build(game, 'brickworks', 2, 4, true); // unter dem Lager
  Object.assign(game.stock.test, { wood: 10, clay: 1 });
  run(game, 31);
  assert.equal(game.stock.test.boards, 1);
  assert.equal(game.stock.test.wood, 10 - 2, 'nach 20 s beginnt der zweite Durchgang');
  assert.equal(game.stock.test.bricks, 1);
  assert.equal(game.stock.test.clay, 0);
});

test('Aufstieg zu Stufe 2 kostet Ziegel und Bretter', () => {
  const game = unlockedGame();
  const house = build(game, 'house', 4, 2);
  Object.assign(game.stock.test, { fish: 1000, schnapps: 1000 });
  run(game, 120);
  assert.equal(upgradeHouse(game, house).reason, 'Baumaterial fehlt');
  Object.assign(game.stock.test, { bricks: 2, boards: 2 });
  assert.ok(upgradeHouse(game, house).ok);
  assert.equal(game.stock.test.bricks, 0);
  assert.equal(game.stock.test.boards, 0);
});
