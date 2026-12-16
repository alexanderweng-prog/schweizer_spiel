import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { moneyFlow } from '../src/core/money.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();

test('Geldhaushalt: Steuern je Stufe, Unterhalt je Typ, Saldo passt zur Kasse', () => {
  const game = startGame(makeWorld(), data);
  assert.ok(placeBuilding(game, 'woodcutter', 3, 4).ok);
  assert.ok(placeBuilding(game, 'distillery', 10, 5).ok); // ohne Weg: steht still
  simulate(game, 0.5);
  const flow = moneyFlow(game);
  const harbor = game.buildings.find((b) => data.buildingById[b.type].harbor);
  assert.equal(flow.income.tier1 ?? 0, (harbor.residents || 0) * data.tierById.tier1.tax);
  assert.equal(flow.expenses.woodcutter, data.buildingById.woodcutter.upkeep);
  assert.equal(flow.expenses.distillery, data.buildingById.distillery.upkeep * data.rules.idleUpkeepShare);
  const before = game.coins;
  for (let t = 0; t < 60; t += 0.5) simulate(game, 0.5);
  assert.ok(Math.abs(game.coins - before - flow.net) < 1, `${game.coins - before} statt ${flow.net}`);
});
