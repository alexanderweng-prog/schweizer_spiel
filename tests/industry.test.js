import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { upgradeHouse } from '../src/core/population.js';
import { researchStatus, startResearch } from '../src/core/progress.js';
import { loadData, addPolice } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};

// Ein Betrieb direkt neben dem Startlager; `stock` wird erst nach dem Bauen gesetzt.
function factory(type, stock) {
  const game = startGame(makeWorld(), data);
  game.unlocked.push(type);
  game.coins = 10000;
  Object.assign(game.stock.test, { wood: 20, bricks: 20, tools: 10, steam_engine: 1 });
  const result = placeBuilding(game, type, 4, 2);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  Object.assign(game.stock.test, stock);
  return game;
}

test('Industrialisierung: Zeitalter per Forschung, danach Dampfkraft vor Textil und Seife', () => {
  const game = startGame(makeWorld(), data);
  game.era = 'early_modern';
  game.researched.push('mining', 'coinage', 'brewing', 'husbandry');
  game.available.push('industrial', 'steam_power', 'textiles');
  game.researchPoints = 100;
  assert.equal(researchStatus(game, data.researchById.steam_power).reason, 'ab Industrialisierung');
  assert.equal(startResearch(game, 'industrial').era.id, 'industrial');
  assert.equal(researchStatus(game, data.researchById.textiles).reason, 'braucht Dampfkraft');
  assert.deepEqual(startResearch(game, 'steam_power').unlocked.map((t) => t.id), ['machine_factory']);
  assert.deepEqual(startResearch(game, 'textiles').unlocked.map((t) => t.id), ['sheep_farm', 'weaving_mill', 'cotton_weaving', 'cotton_weaving_caribbean']);
});

test('Sandgrube muss an der Küste liegen', () => {
  const game = factory('sand_pit');
  assert.match(canPlace(game, 'sand_pit', 11, 3).reason, /muss an Küste liegen/);
  run(game, 20);
  assert.equal(game.stock.test.sand, 1);
});

test('Ketten der Industrialisierung liefern ihre Waren', () => {
  const cases = [
    ['machine_factory', { steel: 1, tools: 1 }, 60, 'steam_engine'],
    ['glassworks', { sand: 1, coal: 1 }, 30, 'glass'],
    ['window_maker', { glass: 1, boards: 1 }, 45, 'windows'],
    ['weaving_mill', { wool: 1 }, 45, 'work_clothes'],
    ['tallow_works', { pigs: 1 }, 45, 'tallow'],
    ['soap_works', { tallow: 1 }, 45, 'soap'],
  ];
  for (const [type, inputs, seconds, output] of cases) {
    const game = factory(type, { ...inputs, [output]: 0 });
    run(game, seconds);
    assert.equal(game.stock.test[output], 1, type);
  }
});

test('Aufstieg zu den Handwerkern: braucht Glasherstellung, kostet Fenster und Ziegel', () => {
  const game = startGame(makeWorld(), data);
  const house = placeBuilding(game, 'house', 4, 2).building;
  Object.assign(house, { tier: 'tier3', residents: 30 });
  addPolice(game);
  const plenty = Object.fromEntries(data.tierById.tier3.needs.map((n) => [n.good, 49]));
  Object.assign(game.stock.test, plenty, { windows: 2, bricks: 2 });
  run(game, 120);
  assert.equal(upgradeHouse(game, house).reason, 'Braucht Forschung «Glasherstellung»');
  game.researched.push('glassmaking');
  assert.ok(upgradeHouse(game, house).ok);
  assert.equal(house.tier, 'tier4');
  assert.equal(data.tierById.tier4.name, 'Handwerker');
  assert.equal(game.stock.test.windows, 0);
  assert.equal(upgradeHouse(game, house).reason, 'Braucht Forschung «Betonbau»');
});
