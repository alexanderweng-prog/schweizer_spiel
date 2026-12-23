import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { sendTransport } from '../src/core/transport.js';
import { loadGood } from '../src/core/trade.js';
import { checkTierUnlocks } from '../src/core/progress.js';
import { ferryGroup, workforceOf } from '../src/core/workforce.js';
import { problemsOf } from '../src/core/overview.js';
import { loadData } from './helpers.js';
import { makeArchipelago } from './testMap.js';

const data = loadData({ workers: true });
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type} bei ${x},${y}: ${result.reason}`);
  return result.building;
};

// Startinsel 'test' (Hafen bei 2,2) und besiedelte zweite Insel (Hafen bei 26,3) ohne eigene Bewohner.
function twoIslands() {
  const game = startGame(makeArchipelago(), data);
  game.coins = 100000;
  const boat = game.transports[0];
  loadGood(game, boat, 'wood', 10);
  sendTransport(game, boat, 27, 0);
  run(game, 60);
  build(game, 'harbor', 26, 3);
  const second = game.buildings.at(-1);
  second.residents = 0;
  for (const id of ['test', 'zweite']) Object.assign(game.stock[id], { boards: 20, bricks: 20, wood: 40 });
  game.unlocked.push('sawmill');
  return { game, second };
}

test('Fähranleger wird mit dem ersten Handwerkerhaus frei und bleibt frei', () => {
  const game = startGame(makeArchipelago(), data);
  game.coins = 100000;
  Object.assign(game.stock.test, { boards: 20, bricks: 20 });
  assert.match(canPlace(game, 'ferry_pier', 4, 2).reason, /Wohnhaus der Stufe Handwerker/);
  const house = build(game, 'house', 2, 4);
  assert.deepEqual(checkTierUnlocks(game).map((t) => t.id), ['marketplace'], 'Marktplatz mit dem ersten Bauernhaus');
  house.tier = 'tier4';
  const fresh = checkTierUnlocks(game).map((t) => t.id);
  for (const id of ['bathhouse', 'cemetery', 'ferry_pier', 'police_station', 'brothel']) assert.ok(fresh.includes(id), id);
  assert.ok(!fresh.includes('theater'), 'Ingenieure-Einrichtungen noch nicht');
  house.tier = 'tier1';
  assert.ok(canPlace(game, 'ferry_pier', 4, 2).ok, 'bleibt frei');
});

test('Inseln mit Fähranleger teilen ihre Arbeitskräfte, ohne Anleger nicht', () => {
  const { game } = twoIslands();
  const mill = build(game, 'sawmill', 28, 4);
  run(game, 1);
  assert.equal(workforceOf(game, 'zweite').tier1?.available ?? 0, 0);
  assert.equal(mill.status, 'noWorkers');

  game.unlocked.push('ferry_pier');
  build(game, 'ferry_pier', 4, 2);
  assert.deepEqual(ferryGroup(game, 'zweite'), ['zweite'], 'ein Anleger allein reicht nicht');
  build(game, 'ferry_pier', 28, 3);
  run(game, 1);
  assert.deepEqual(ferryGroup(game, 'zweite').sort(), ['test', 'zweite']);
  const shared = workforceOf(game, 'zweite').tier1;
  assert.deepEqual(shared, workforceOf(game, 'test').tier1, 'beide Inseln sehen denselben Verbund');
  assert.ok(shared.available >= 10, JSON.stringify(shared));
  run(game, 30);
  assert.equal(mill.status, 'working');
});

test('Ein einzelner Fähranleger meldet, dass die Gegenstelle fehlt', () => {
  const { game } = twoIslands();
  game.unlocked.push('ferry_pier');
  const pier = build(game, 'ferry_pier', 4, 2);
  assert.ok(problemsOf(game, pier).some((p) => p.key === 'ferryAlone'));
  build(game, 'ferry_pier', 28, 3);
  assert.ok(!problemsOf(game, pier).some((p) => p.key === 'ferryAlone'));
});
