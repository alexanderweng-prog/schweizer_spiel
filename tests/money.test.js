import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { goodsBalance, recentCycles, simulate } from '../src/core/economy.js';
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

test('Schwierigkeit verändert Steuern, Unterhalt und Startgeld', () => {
  const rich = loadData({ economy: true });
  const play = (difficulty) => {
    const game = startGame(makeWorld(), rich, difficulty);
    const start = game.coins;
    assert.ok(placeBuilding(game, 'woodcutter', 3, 4).ok);
    const house = placeBuilding(game, 'house', 4, 2).building;
    house.residents = 10;
    simulate(game, 0.5);
    return { start, flow: moneyFlow(game) };
  };
  const easy = play('easy');
  const normal = play('normal');
  const hard = play('hard');
  const { easy: e, normal: n, hard: h } = rich.difficultyById;
  assert.equal(normal.start, rich.mode.start.coins);
  assert.equal(easy.start, Math.round(rich.mode.start.coins * e.startCoinsFactor));
  assert.ok(Math.abs(easy.flow.income.tier1 - normal.flow.income.tier1 * e.taxFactor) < 1e-9);
  assert.ok(Math.abs(hard.flow.expenses.woodcutter - normal.flow.expenses.woodcutter * h.upkeepFactor) < 1e-9);
  assert.equal(n.taxFactor, 1);
});

test('Gebäude zählen ihre Arbeitsgänge der letzten Minute (nicht gespeichert)', () => {
  const game = startGame(makeWorld(), data);
  const cutter = placeBuilding(game, 'woodcutter', 3, 4).building;
  for (let t = 0; t < 90; t += 0.5) simulate(game, 0.5);
  const recent = recentCycles(game, cutter);
  assert.equal(recent.span, 60);
  const expected = Math.floor((60 * cutter.efficiency) / data.buildingById.woodcutter.production.time);
  assert.ok(Math.abs(recent.count - expected) <= 1, `${recent.count} ≈ ${expected}`);
});

test('Warenbilanz: Herstellung der Betriebe und Verbrauch der Bewohner je Minute', () => {
  const game = startGame(makeWorld(), data);
  const cutter = placeBuilding(game, 'woodcutter', 3, 4).building;
  const house = placeBuilding(game, 'house', 4, 2).building;
  assert.ok(house, 'Haus gebaut');
  simulate(game, 0.5);
  const balance = goodsBalance(game, 'test');
  assert.equal(balance.producers.wood, 1);
  assert.ok(Math.abs(balance.made.wood - (60 / 15) * cutter.efficiency) < 1e-9);
  const fish = data.tierById[house.tier].needs.find((n) => n.good === 'fish');
  assert.ok(Math.abs(balance.usedByResidents.fish - house.residents * fish.perResidentPerMinute) < 1e-9);
});
