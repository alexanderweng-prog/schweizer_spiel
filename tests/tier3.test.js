import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { upgradeHouse } from '../src/core/population.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  return result.building;
};
const plenty = (tier) => Object.fromEntries(data.tierById[tier].needs.map((n) => [n.good, 49]));

test('Stufennamen und Bedürfnisse der Handwerker', () => {
  assert.deepEqual(data.tiers.map((t) => t.name), ['Bauern', 'Bürger', 'Handwerker']);
  assert.deepEqual(
    data.tierById.tier3.needs.map((n) => n.good),
    ['fish', 'schnapps', 'bread', 'beer', 'sausage', 'tools'],
  );
});

test('Aufstieg zu den Handwerkern: braucht Bergbau, kostet Werkzeug und Ziegel', () => {
  const game = startGame(makeWorld(), data);
  const house = build(game, 'house', 4, 2);
  house.tier = 'tier2';
  house.residents = 20;
  Object.assign(game.stock.test, plenty('tier2'), { tools: 2, bricks: 2 });
  run(game, 120);
  assert.equal(house.residents, 20);
  assert.equal(upgradeHouse(game, house).reason, 'Braucht Forschung «Bergbau»');
  game.researched.push('mining');
  assert.ok(upgradeHouse(game, house).ok);
  assert.equal(house.tier, 'tier3');
  assert.equal(game.stock.test.tools, 0);
  assert.equal(upgradeHouse(game, house).reason, 'Höchste Stufe erreicht');
});

test('Handwerker-Haus wächst nur mit allen sechs Waren auf 30 Bewohner', () => {
  const game = startGame(makeWorld(), data);
  const house = build(game, 'house', 4, 2);
  Object.assign(house, { tier: 'tier3', residents: 20 });
  Object.assign(game.stock.test, plenty('tier3'));
  game.stock.test.beer = 0;
  run(game, 200);
  assert.ok(house.residents < 30, `ohne Bier: ${house.residents}`);
  game.stock.test.beer = 49;
  Object.assign(game.stock.test, plenty('tier3'));
  run(game, 200);
  assert.equal(house.residents, 30);
});

test('Bier: Malz + Hopfen in der Brauerei; Wurst: Schweine in der Metzgerei', () => {
  const game = startGame(makeWorld(), data);
  game.unlocked.push('malthouse', 'brewery', 'butcher');
  game.coins = 10000;
  Object.assign(game.stock.test, { wood: 40, bricks: 20, wheat: 1, hops: 1, pigs: 1 });
  build(game, 'malthouse', 4, 2);
  build(game, 'brewery', 2, 4);
  run(game, 100);
  assert.equal(game.stock.test.beer, 1);

  const other = startGame(makeWorld(), data);
  other.unlocked.push('butcher');
  Object.assign(other.stock.test, { bricks: 4, pigs: 1 });
  build(other, 'butcher', 4, 2);
  run(other, 61);
  assert.equal(other.stock.test.sausage, 1);
});

test('Händlerpreise verweisen auf bekannte Waren; Gold verkauft er nicht', () => {
  const trader = data.region.territories.find((t) => t.trader).trader;
  for (const id of [...Object.keys(trader.sells), ...Object.keys(trader.buys)]) assert.ok(data.goodById[id], id);
  for (const [id, price] of Object.entries(trader.sells)) {
    if (trader.buys[id] !== undefined) assert.ok(trader.buys[id] < price, `${id}: Ankauf unter Verkauf`);
  }
  assert.equal(trader.sells.gold_ore, undefined);
});
