import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { upgradeHouse } from '../src/core/population.js';
import { loadData, addPolice } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};

function factory(type, stock) {
  const game = startGame(makeWorld(), data);
  game.unlocked.push(type);
  game.coins = 10000;
  Object.assign(game.stock.test, { bricks: 20, tools: 10, windows: 4, steam_engine: 1 });
  const result = placeBuilding(game, type, 4, 2);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  Object.assign(game.stock.test, stock);
  return game;
}

test('Ketten der Ingenieure liefern ihre Waren', () => {
  const cases = [
    ['brass_works', { copper: 1, zinc: 1 }, 60, 'brass'],
    ['glasses_factory', { glass: 1, brass: 1 }, 90, 'glasses'],
    ['filament_factory', { coal: 1 }, 60, 'filaments'],
    ['bulb_factory', { glass: 1, filaments: 1 }, 60, 'light_bulbs'],
    ['gold_smelter', { gold_ore: 1, coal: 1 }, 60, 'gold_bars'],
    ['watchmaker', { glass: 1, gold_bars: 1 }, 45, 'pocket_watches'],
    ['sewing_factory', { steel: 1, wood: 1 }, 30, 'sewing_machines'],
    ['concrete_works', { steel: 1, cement: 1 }, 60, 'reinforced_concrete'],
  ];
  for (const [type, inputs, seconds, output] of cases) {
    const game = factory(type, { ...inputs, [output]: 0 });
    run(game, seconds);
    assert.equal(game.stock.test[output], 1, type);
  }
});

test('Aufstieg zu den Ingenieuren: braucht Betonbau, kostet Stahlbeton und Fenster', () => {
  const game = startGame(makeWorld(), data);
  const house = placeBuilding(game, 'house', 4, 2).building;
  Object.assign(house, { tier: 'tier4', residents: 40 });
  addPolice(game);
  const plenty = Object.fromEntries(data.tierById.tier4.needs.map((n) => [n.good, 49]));
  Object.assign(game.stock.test, plenty, { reinforced_concrete: 2, windows: 2 });
  run(game, 120);
  assert.equal(upgradeHouse(game, house).reason, 'Braucht Forschung «Betonbau»');
  game.researched.push('concrete');
  assert.ok(upgradeHouse(game, house).ok);
  assert.equal(house.tier, 'tier5');
  assert.equal(data.tierById.tier5.name, 'Ingenieure');
  assert.equal(game.stock.test.reinforced_concrete, 0);
  for (const good of ['glasses', 'light_bulbs', 'pocket_watches', 'sewing_machines']) {
    assert.ok(data.tierById.tier5.needs.some((n) => n.good === good), good);
  }
  assert.equal(upgradeHouse(game, house).reason, 'Höchste Stufe erreicht');
});
