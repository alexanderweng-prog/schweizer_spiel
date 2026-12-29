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

// Sägewerk (6 Bauern) direkt am Hafen, Holz genug; `residents` Bauern in einem verbundenen Haus.
function sawmillGame(residents) {
  const game = startGame(makeWorld(), data);
  game.unlocked.push('sawmill');
  game.coins = 10000;
  Object.assign(game.stock.test, { wood: 49 });
  game.buildings[0].residents = 0; // Hafenbewohner hier nicht mitzählen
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

test('freie Leute höherer Stufen füllen fehlende Arbeitskräfte tieferer Stufen auf', () => {
  const { game, mill } = sawmillGame(2); // 2 Bauern, das Sägewerk braucht 6
  const citizens = build(game, 'house', 5, 4);
  Object.assign(citizens, { tier: 'tier2', residents: 3, connected: true });
  assert.deepEqual(workforceOf(game, 'test').tier1, { available: 5, needed: 6, helped: 3 });
  assert.deepEqual(workforceOf(game, 'test').tier2, { available: 0, needed: 0, lent: 3 });
  // Regel abgeschaltet: keine Aushilfe.
  game.data = { ...game.data, rules: { ...game.data.rules, workersHelpDown: false } };
  assert.deepEqual(workforceOf(game, 'test').tier1, { available: 2, needed: 6 });
  assert.ok(mill);
});

test('der Hafen bringt 10 Bauern mit: Arbeitskräfte und Steuern ohne Bedürfnisse', () => {
  const game = startGame(makeWorld(), data);
  const harbor = game.buildings[0];
  assert.equal(harbor.residents, 10);
  assert.deepEqual(workforceOf(game, 'test'), { tier1: { available: 10, needed: 0 } });
  const coins = game.coins;
  run(game, 60);
  assert.equal(harbor.residents, 10, 'feste Belegung');
  assert.ok(Math.abs(game.coins - (coins + 10 * data.tierById.tier1.tax)) < 1e-6);
});
