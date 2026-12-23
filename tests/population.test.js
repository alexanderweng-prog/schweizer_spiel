import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { downgradeHouse, easeFactor, needRate, targetResidents, upgradeHouse, upgradeStatus } from '../src/core/population.js';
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
  assert.equal(upgradeStatus(game, house).reason, 'Baumaterial fehlt');

  Object.assign(game.stock.test, { bricks: 10, boards: 10 });
  assert.ok(upgradeHouse(game, house).ok);
  assert.equal(house.tier, 'tier2');
  assert.equal(game.stock.test.bricks, 10 - tier1.upgrade.cost.bricks);
  assert.equal(upgradeStatus(game, house).ok, false);
});

test('Rückbau: Haus geht eine Stufe zurück, Bewohner passen sich an, kein Material zurück', () => {
  const game = startGame(makeWorld(), data);
  const house = placeBuilding(game, 'house', 4, 2).building;
  assert.equal(downgradeHouse(game, house).ok, false, 'Bauern sind die unterste Stufe');
  Object.assign(house, { tier: 'tier3', residents: data.tierById.tier3.maxResidents, satisfaction: { beer: 1, fish: 1 } });
  const bricks = game.stock.test.bricks;
  assert.ok(downgradeHouse(game, house).ok);
  assert.equal(house.tier, 'tier2');
  assert.ok(house.residents <= data.tierById.tier2.maxResidents);
  assert.equal(house.satisfaction.beer, undefined, 'Bier ist kein Bedürfnis der Bürger');
  assert.equal(house.satisfaction.fish, 1);
  assert.equal(game.stock.test.bricks, bricks);
  assert.ok(downgradeHouse(game, house).ok);
  assert.equal(house.tier, 'tier1');
});

test('leichter Anfang: Bauern brauchen zuerst weniger Schnaps, bis zur Grenze steigt es auf den vollen Wert', () => {
  const eased = loadData({ ease: true });
  const ease = eased.rules.startEase;
  const game = startGame(makeWorld(), eased);
  const house = placeBuilding(game, 'house', 4, 2).building;
  const schnapps = eased.tierById.tier1.needs.find((n) => n.good === 'schnapps');
  const fish = eased.tierById.tier1.needs.find((n) => n.good === 'fish');
  house.residents = 0;
  assert.equal(easeFactor(game), ease.share);
  assert.equal(needRate(game, 'tier1', schnapps), schnapps.perResidentPerMinute * ease.share);
  assert.equal(needRate(game, 'tier1', fish), fish.perResidentPerMinute, 'Fisch bleibt voll');
  assert.equal(needRate(game, 'tier2', eased.tierById.tier2.needs.find((n) => n.good === 'schnapps')), schnapps.perResidentPerMinute);
  house.residents = ease.until / 2;
  assert.ok(Math.abs(easeFactor(game) - (ease.share + (1 - ease.share) / 2)) < 1e-9);
  house.residents = ease.until * 3;
  assert.equal(needRate(game, 'tier1', schnapps), schnapps.perResidentPerMinute);
});
