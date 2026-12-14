import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { workforceOf } from '../src/core/workforce.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData({ workers: true });
// Die Bewohnerzahl wird festgehalten (ohne Waren würde sie sonst schrumpfen).
const run = (game, seconds, residents = 0) => {
  const house = game.buildings.find((b) => b.tier);
  for (let t = 0; t < seconds; t += 0.5) {
    if (house) house.residents = residents;
    simulate(game, 0.5);
  }
};
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  return result.building;
};

// Sägewerk (6 Bauern) direkt am Lager, Holz genug; `residents` Bauern in einem verbundenen Haus.
function sawmillGame(residents) {
  const game = startGame(makeWorld(), data);
  game.unlocked.push('sawmill');
  game.coins = 10000;
  Object.assign(game.stock.test, { wood: 49 });
  const mill = build(game, 'sawmill', 4, 2);
  if (residents) build(game, 'house', 2, 4).residents = residents;
  return { game, mill };
}

test('jeder Produktionsbetrieb braucht Arbeitskräfte einer Stufe, öffentliche Gebäude nicht', () => {
  for (const type of data.buildings) {
    assert.equal(!!type.workers, !!type.production, type.id);
    if (type.workers) assert.ok(data.tierById[type.workers.tier] && type.workers.count > 0, type.id);
  }
});

test('ohne Bewohner steht der Betrieb still', () => {
  const { game, mill } = sawmillGame(0);
  run(game, 40);
  assert.equal(game.stock.test.boards, 0);
  assert.equal(mill.status, 'noWorkers');
});

test('volle Belegung: normales Tempo; halbe Belegung: halbes Tempo', () => {
  const full = sawmillGame(6);
  run(full.game, 20, 6);
  assert.equal(full.game.stock.test.boards, 1);

  const half = sawmillGame(3);
  run(half.game, 20, 3);
  assert.equal(half.game.stock.test.boards, 0);
  run(half.game, 20, 3);
  assert.equal(half.game.stock.test.boards, 1);
});

test('Arbeitskräfte zählen je Stufe und Insel; stillgelegte Betriebe brauchen keine', () => {
  const { game, mill } = sawmillGame(5);
  assert.deepEqual(workforceOf(game, 'test'), { tier1: { available: 5, needed: 6 } });
  mill.paused = true;
  assert.deepEqual(workforceOf(game, 'test'), { tier1: { available: 5, needed: 0 } });
});
