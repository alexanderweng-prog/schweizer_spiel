import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { cartSummary, problemsOf, settledTerritories, territorySummary } from '../src/core/overview.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

// Testkarte: Hafen bei (2,2), Wald x3–8 / Zeilen 5–8, Acker x11–15.
const data = loadData();
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type} bei ${x},${y}: ${result.reason}`);
  return result.building;
};
const keys = (problems) => problems.map((p) => p.key);

test('Ohne Wegverbindung meldet ein Gebäude ein schweres Problem', () => {
  const game = startGame(makeWorld(), data);
  const cutter = build(game, 'woodcutter', 4, 5);
  simulate(game, 1);
  const problems = problemsOf(game, cutter);
  assert.deepEqual(keys(problems), ['notConnected']);
  assert.equal(problems[0].level, 'bad');
});

test('Fehlende Eingangsware wird mit Namen gemeldet', () => {
  const game = startGame(makeWorld(), data);
  for (let x = 2; x <= 16; x++) build(game, 'road', x, 4);
  game.unlocked.push('sawmill');
  const mill = build(game, 'sawmill', 11, 2);
  game.stock.test.wood = 0;
  simulate(game, 1);
  const problem = problemsOf(game, mill).find((p) => p.key === 'noInputs');
  assert.ok(problem, 'noInputs gemeldet');
  assert.match(problem.text, /Holz/);
  game.stock.test.wood = 10;
  mill.paused = true;
  assert.deepEqual(keys(problemsOf(game, mill)), ['paused']);
});

test('Unerfüllte Bedürfnisse eines Hauses werden gemeldet', () => {
  const game = startGame(makeWorld(), data);
  for (let x = 2; x <= 16; x++) build(game, 'road', x, 4);
  const house = build(game, 'house', 14, 2);
  game.stock.test.fish = 0;
  simulate(game, 5);
  const problem = problemsOf(game, house).find((p) => p.key === 'needs');
  assert.ok(problem);
  assert.match(problem.text, /Fisch/);
});

test('Übersicht zählt Gebäude je Typ, mittelt die Effizienz und fasst Probleme zusammen', () => {
  const game = startGame(makeWorld(), data);
  for (let x = 2; x <= 16; x++) build(game, 'road', x, 4);
  build(game, 'woodcutter', 4, 5);
  build(game, 'woodcutter', 6, 5);
  const lonely = build(game, 'woodcutter', 4, 7);
  build(game, 'road', 9, 7); // Weg ohne Verbindung zählt nicht mit
  simulate(game, 1);
  const summary = territorySummary(game, 'test');
  assert.ok(!summary.buildings.some((r) => r.type === 'road'), 'Wege nicht gelistet');
  const row = summary.buildings.find((r) => r.type === 'woodcutter');
  assert.equal(row.count, 3);
  const connected = game.buildings.filter((b) => b.type === 'woodcutter' && b.connected);
  const expected = connected.reduce((s, b) => s + b.efficiency, 0) / 3; // einer steht (0)
  assert.ok(Math.abs(row.efficiency - expected) < 1e-9, `${row.efficiency} ≈ ${expected}`);
  assert.equal(lonely.connected, false);
  assert.equal(row.problems.find((p) => p.key === 'notConnected').count, 1);
  assert.equal(row.problemBuildings[0], lonely, 'schweres Problem zuerst');
  assert.deepEqual(settledTerritories(game).map((t) => t.id), ['test']);
});

test('Häuser werden je Stufe mit Bewohnern gezählt', () => {
  const game = startGame(makeWorld(), data);
  for (let x = 2; x <= 16; x++) build(game, 'road', x, 4);
  build(game, 'house', 14, 2);
  build(game, 'house', 12, 2);
  simulate(game, 1);
  const tier = territorySummary(game, 'test').houses.find((h) => h.tier === 'tier1');
  assert.equal(tier.count, 2);
  assert.equal(tier.maxResidents, 2 * data.tierById.tier1.maxResidents);
  assert.ok(tier.residents > 0);
});

test('Volles Inselllager bei der eigenen Ware: Hinweis auf zu viele Betriebe', () => {
  const game = startGame(makeWorld(), data);
  const cutter = build(game, 'woodcutter', 3, 4);
  game.stock.test.wood = 10000;
  simulate(game, 1);
  const problem = problemsOf(game, cutter).find((p) => p.key === 'oversupply');
  assert.ok(problem, keys(problemsOf(game, cutter)).join());
  assert.match(problem.text, /Zu viel Holz.*Stilllegen/);
});

test('Karren je Insel: Anzahl und unterwegs', () => {
  const game = startGame(makeWorld(), data);
  game.carts = [
    { territoryId: 'test', cargo: null, path: [], legs: [] },
    { territoryId: 'test', cargo: { good: 'wood', amount: 2 }, path: [{ x: 1, y: 1 }], legs: [] },
    { territoryId: 'other', cargo: null, path: [], legs: [] },
  ];
  assert.deepEqual(cartSummary(game, 'test'), { total: 2, busy: 1 });
});
