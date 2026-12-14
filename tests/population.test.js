import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { targetResidents, upgradeHouse, upgradeStatus } from '../src/core/population.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const tier1 = data.tierById.tier1;
const run = (game, seconds, step = 0.5) => {
  for (let t = 0; t < seconds; t += step) simulate(game, step);
};
function gameWithHouse({ connected = true } = {}) {
  const game = startGame(makeWorld(), data);
  // (4,2) grenzt direkt ans Lager, (15,8) liegt ohne Weg im Landesinneren
  const house = placeBuilding(game, 'house', connected ? 4 : 15, connected ? 2 : 8).building;
  return { game, house };
}

test('ohne Waren bleibt ein Haus auf der Grundbelegung', () => {
  const { game, house } = gameWithHouse();
  game.stock.test.fish = 0;
  run(game, 120);
  assert.equal(house.residents, tier1.baseResidents);
});

test('ein erfülltes Bedürfnis bringt einen Teil der Bewohner', () => {
  const { game, house } = gameWithHouse();
  game.stock.test.fish = 1000;
  run(game, 120);
  assert.equal(house.residents, targetResidents(game, house));
  assert.equal(house.residents, tier1.baseResidents + (tier1.maxResidents - tier1.baseResidents) / 2);
});

test('alle Bedürfnisse erfüllt: Haus wird voll, Waren werden verbraucht, Steuern fliessen', () => {
  const { game, house } = gameWithHouse();
  Object.assign(game.stock.test, { fish: 1000, schnapps: 1000 });
  const coinsBefore = game.coins;
  run(game, 120);
  assert.equal(house.residents, tier1.maxResidents);
  assert.ok(game.stock.test.fish < 1000 && game.stock.test.schnapps < 1000);
  assert.ok(game.coins > coinsBefore);
});

test('unverbundene Häuser werden nicht versorgt und zahlen keine Steuern', () => {
  const { game, house } = gameWithHouse({ connected: false });
  Object.assign(game.stock.test, { fish: 1000, schnapps: 1000 });
  const coinsBefore = game.coins;
  run(game, 120);
  assert.equal(house.connected, false);
  assert.equal(house.residents, tier1.baseResidents);
  assert.equal(game.coins, coinsBefore);
});

test('Bewohner ziehen aus, wenn Waren fehlen', () => {
  const { game, house } = gameWithHouse();
  Object.assign(game.stock.test, { fish: 1000, schnapps: 1000 });
  run(game, 120);
  Object.assign(game.stock.test, { fish: 0, schnapps: 0 });
  run(game, 120);
  assert.equal(house.residents, tier1.baseResidents);
});

test('Aufstieg: erst wenn das Haus voll ist und Baumaterial vorhanden ist', () => {
  const { game, house } = gameWithHouse();
  assert.equal(upgradeStatus(game, house).ok, false);

  Object.assign(game.stock.test, { fish: 1000, schnapps: 1000 });
  run(game, 120);
  game.stock.test.wood = 0;
  assert.equal(upgradeStatus(game, house).reason, 'Baumaterial fehlt');

  game.stock.test.wood = 10;
  const coins = game.coins;
  assert.ok(upgradeHouse(game, house).ok);
  assert.equal(house.tier, 'tier2');
  assert.equal(game.stock.test.wood, 10 - tier1.upgrade.cost.wood);
  assert.equal(game.coins, coins - tier1.upgrade.cost.coins);
  assert.equal(upgradeStatus(game, house).ok, false);
});
