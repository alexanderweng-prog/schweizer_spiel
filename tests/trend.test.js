import test from 'node:test';
import assert from 'node:assert/strict';
import { startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { trendOf } from '../src/core/trend.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let i = 0; i < seconds * 10; i++) simulate(game, 0.1);
};

test('Verlauf: zu Beginn keine Angabe, danach Veränderung pro Minute', () => {
  const game = startGame(makeWorld(), data);
  assert.deepEqual(trendOf(game, 'test'), {});
  run(game, 20);
  assert.equal(Math.round(trendOf(game, 'test').wood), 0);
  // Gleichmässiger Zuwachs: 1 Holz alle 6 s = +10 pro Minute
  for (let i = 0; i < 30; i++) {
    game.stock.test.wood += 1;
    run(game, 6);
  }
  assert.ok(Math.abs(trendOf(game, 'test').wood - 10) < 1.5, String(trendOf(game, 'test').wood));
  game.stock.test.wood -= 20;
  run(game, 0.1);
  assert.ok(trendOf(game, 'test').wood < 0);
});

test('Verlauf bleibt auf das Zeitfenster beschränkt', () => {
  const game = startGame(makeWorld(), data);
  run(game, 300);
  const span = game.time - game.trend[0].time;
  assert.ok(span <= data.rules.trendWindow + 5, String(span));
});
