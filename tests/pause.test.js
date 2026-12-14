import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, setPaused, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.25) simulate(game, 0.25);
};
function gameWithFisher() {
  const game = startGame(makeWorld(), data);
  const fisher = placeBuilding(game, 'fisher', 4, 2).building; // direkt am Lager
  return { game, fisher };
}

test('stillgelegter Betrieb produziert nicht und zahlt reduzierten Unterhalt', () => {
  const { game, fisher } = gameWithFisher();
  assert.ok(setPaused(game, fisher, true).ok);
  const coins = game.coins;
  const fish = game.stock.test.fish;
  run(game, 60);
  assert.equal(game.stock.test.fish, fish);
  assert.equal(fisher.status, 'paused');
  const upkeep = data.buildingById.fisher.upkeep * data.rules.pausedUpkeepShare;
  assert.ok(Math.abs(coins - upkeep - game.coins) < 1e-6);
});

test('wieder in Betrieb genommen, wird die angefangene Arbeit fertig', () => {
  const { game, fisher } = gameWithFisher();
  const fish = game.stock.test.fish;
  run(game, 15); // 15 von 20 Sekunden
  setPaused(game, fisher, true);
  run(game, 60);
  setPaused(game, fisher, false);
  run(game, 5.5);
  assert.equal(game.stock.test.fish, fish + 1);
});

test('Wohnhäuser und Wege lassen sich nicht stilllegen', () => {
  const game = startGame(makeWorld(), data);
  const house = placeBuilding(game, 'house', 4, 2).building;
  assert.equal(setPaused(game, house, true).ok, false);
});

test('Stilllegung wird gespeichert', () => {
  const { game, fisher } = gameWithFisher();
  setPaused(game, fisher, true);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.equal(loaded.buildings.find((b) => b.type === 'fisher').paused, true);
});
