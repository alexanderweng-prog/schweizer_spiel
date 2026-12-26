import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { researchStatus, startResearch } from '../src/core/progress.js';
import { createWorld } from '../src/core/world.js';
import { countResources } from '../src/core/fairness.js';
import { moneyFlow } from '../src/core/money.js';
import { loadData } from './helpers.js';
import { MOUNTAIN_MAP, makeWorld } from './testMap.js';

const data = loadData();
const METAL = ['iron_mine', 'coal_mine', 'foundry', 'smithy', 'gold_mine', 'mint'];
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  return result.building;
};
function metalGame(rows) {
  const game = startGame(makeWorld(rows), data);
  game.unlocked.push(...METAL);
  game.coins = 10000;
  Object.assign(game.stock.test, { wood: 40, bricks: 40, tools: 20 });
  return game;
}

test('Bergbau und Münzwesen gibt es erst in der Frühen Neuzeit', () => {
  const game = startGame(makeWorld(), data);
  game.available.push('mining', 'coinage');
  game.researchPoints = 100;
  assert.equal(researchStatus(game, data.researchById.mining).reason, 'ab Frühe Neuzeit');
  game.era = 'early_modern';
  assert.deepEqual(startResearch(game, 'mining').unlocked.map((t) => t.id), ['iron_mine', 'coal_mine', 'foundry', 'smithy', 'coast_cannon', 'cannon_foundry', 'saltpeter_works', 'powder_mill']);
  assert.deepEqual(startResearch(game, 'coinage').unlocked.map((t) => t.id), ['gold_mine', 'mint', 'gold_smelter']);
});

test('Minen brauchen ihr Vorkommen im Gebirge und fördern Erz bzw. Kohle', () => {
  const game = metalGame(MOUNTAIN_MAP);
  for (let x = 2; x <= 12; x++) build(game, 'road', x, 3);
  assert.match(canPlace(game, 'iron_mine', 8, 4).reason, /Kein passender Rohstoff/);
  const iron = build(game, 'iron_mine', 3, 4);
  build(game, 'coal_mine', 7, 4);
  build(game, 'gold_mine', 11, 4);
  assert.ok(iron.connected);
  run(game, 150);
  assert.equal(game.stock.test.iron_ore, 10);
  assert.equal(game.stock.test.coal, 10);
  assert.equal(game.stock.test.gold_ore, 1, 'Goldmine ist langsam');
});

test('Giesserei: Eisenerz + Kohle → Stahl; Schmiede: Stahl → Werkzeug', () => {
  const game = metalGame();
  Object.assign(game.stock.test, { iron_ore: 1, coal: 1 });
  build(game, 'foundry', 4, 2);
  run(game, 31);
  assert.equal(game.stock.test.steel, 1);
  assert.equal(game.stock.test.iron_ore, 0);
  build(game, 'smithy', 2, 4);
  run(game, 46);
  assert.equal(game.stock.test.tools, 21);
});

test('Münzprägerei macht aus Goldbarren Münzen für die Kasse', () => {
  const game = metalGame();
  Object.assign(game.stock.test, { gold_bars: 1 });
  build(game, 'mint', 2, 4);
  run(game, 0.5);
  const flow = moneyFlow(game);
  assert.equal(flow.minted.mint, 250, 'Münzprägerei als Einnahme: 250 pro Minute');
  assert.equal(flow.net, flow.minted.mint + (flow.income.tier1 || 0) - flow.expenses.mint);
  const coins = game.coins;
  run(game, 60);
  const upkeep = data.buildingById.mint.upkeep;
  assert.ok(Math.abs(game.coins - (coins + 250 - upkeep)) < 1, `${game.coins - coins}`);
  assert.equal(game.stock.test.gold_bars, 0);
});

test('Weltkarte: Startinsel hat Eisen und Kohle, aber kein Gold; Gold liegt auf der Waldinsel', () => {
  for (const seed of ['a', 'b', 'c']) {
    const world = createWorld(seed, data.region, data);
    const count = (id) => countResources(world.territories.find((t) => t.id === id));
    assert.ok(count('start').iron >= 4 && count('start').coal >= 4, seed);
    assert.equal(count('start').gold, undefined, seed);
    assert.ok(count('forest').gold >= 6, seed);
  }
});

test('Taktzeit stimmt genau: 10 Arbeitsgänge à 15 s in 150 s, auch bei kleinen Schritten', () => {
  for (const step of [0.25, 0.5, 1]) {
    const game = metalGame(MOUNTAIN_MAP);
    for (let x = 2; x <= 6; x++) build(game, 'road', x, 3);
    build(game, 'iron_mine', 3, 4);
    for (let t = 0; t < 150 - 1e-9; t += step) simulate(game, step);
    assert.equal(game.stock.test.iron_ore, 10, `Schritt ${step}`);
  }
});

test('Wege im Gebirge sind möglich und kosten den Aufschlag aus terrainCost, Abreissen erstattet anteilig', () => {
  const game = startGame(makeWorld(MOUNTAIN_MAP), data);
  game.coins = 100;
  const stock = game.stock[game.world.territories[0].id];
  stock.wood = 10;
  const extra = data.buildingById.road.terrainCost.mountain;
  assert.ok(placeBuilding(game, 'road', 4, 4).ok, 'Hang bleibt gratis');
  assert.equal(game.coins, 100);
  const result = placeBuilding(game, 'road', 2, 5);
  assert.ok(result.ok, result.reason);
  assert.equal(game.coins, 100 - extra.coins);
  assert.equal(stock.wood, 10 - extra.wood);
  stock.wood = 0;
  assert.equal(canPlace(game, 'road', 2, 6).ok, false, 'ohne Holz kein Bergweg');
});

test('Kanonengiesserei macht aus Stahl, Kohle und Schwarzpulver Kanonen; das Kriegsschiff braucht Kanonen', () => {
  const game = metalGame();
  game.unlocked.push('cannon_foundry');
  for (let x = 2; x <= 16; x++) build(game, 'road', x, 4);
  Object.assign(game.stock.test, { steel: 4, coal: 2, cannons: 0 });
  build(game, 'cannon_foundry', 8, 5);
  const time = data.buildingById.cannon_foundry.production.time;
  run(game, 2 * time + 1);
  assert.equal(game.stock.test.cannons, 2);
  assert.equal(game.stock.test.steel, 0);
  assert.equal(game.stock.test.gunpowder, 0);
  assert.ok(data.transportById.warship.cost.cannons > 0, 'Kriegsschiff kostet Kanonen');
});
