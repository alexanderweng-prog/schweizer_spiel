import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { normalStock, traderMarket, traderTrade } from '../src/core/market.js';
import { loadData } from './helpers.js';

const data = loadData({ market: true });
const traderOf = (game) => game.world.territories.find((t) => t.trader && !t.offMap);

test('Händler: Preis steigt, wenn der Vorrat sinkt, und fällt, wenn viel angekauft wird', () => {
  const game = createGame('market', data);
  const t = traderOf(game);
  const good = Object.keys(t.trader.sells).find((g) => t.trader.buys[g] !== undefined);
  const base = traderMarket(game, t);
  assert.equal(base.sells[good], t.trader.sells[good], 'beim Normalstand der feste Preis');
  const normal = normalStock(game, t.trader, good);
  assert.equal(base.available[good], normal);
  traderTrade(game, t, good, normal, true);
  const empty = traderMarket(game, t);
  assert.equal(empty.available[good], 0, 'leer');
  assert.ok(empty.sells[good] > base.sells[good], 'teurer');
  traderTrade(game, t, good, normal * 3, false);
  const full = traderMarket(game, t);
  assert.ok(full.buys[good] < t.trader.buys[good], 'Preisdruck: zahlt weniger');
});

test('Händler: Vorrat füllt sich wieder auf und wird gespeichert', () => {
  const game = createGame('market', data);
  const t = traderOf(game);
  const good = Object.keys(t.trader.sells)[0];
  const normal = normalStock(game, t.trader, good);
  traderTrade(game, t, good, normal, true);
  for (let i = 0; i < 30; i++) simulate(game, 1);
  const half = traderMarket(game, t).available[good];
  assert.ok(half > 0 && half < normal, 'füllt sich langsam');
  const copy = deserialize(serialize(game), data);
  assert.equal(traderMarket(copy, traderOf(copy)).available[good], half);
  for (let i = 0; i < 700; i++) simulate(game, 1);
  assert.equal(traderMarket(game, t).available[good], normal, 'wieder normal');
});
