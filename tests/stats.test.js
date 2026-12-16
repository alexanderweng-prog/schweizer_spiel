import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { coinSeries, goodsSeen, residentsByTier, sampleTimes, stockSeries } from '../src/core/stats.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};

test('Statistik nimmt alle 10 s einen Wert auf und begrenzt die Anzahl', () => {
  const game = startGame(makeWorld(), data);
  run(game, 35);
  assert.deepEqual(sampleTimes(game), [0.5, 10.5, 20.5, 30.5]);
  game.stock.test.wood = 42.7;
  run(game, 10);
  assert.equal(stockSeries(game, 'test', 'wood').at(-1), 42);
  assert.ok(goodsSeen(game, 'test').includes('wood'));
  assert.equal(coinSeries(game).length, 5);
  const limit = data.rules.stats.samples;
  run(game, limit * data.rules.stats.interval);
  assert.equal(sampleTimes(game).length, limit);
});

test('Bewohner je Stufe zählen Häuser', () => {
  const game = startGame(makeWorld(), data);
  for (let x = 2; x <= 16; x++) placeBuilding(game, 'road', x, 4);
  placeBuilding(game, 'house', 14, 2);
  simulate(game, 1);
  assert.equal(residentsByTier(game).tier1, data.tierById.tier1.baseResidents);
});

test('Der Verlauf wird nicht gespeichert', () => {
  const game = startGame(makeWorld(), data);
  run(game, 30);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.equal(sampleTimes(loaded).length, 0);
});
