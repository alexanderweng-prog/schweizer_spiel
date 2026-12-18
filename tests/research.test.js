import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { researchStatus, startResearch } from '../src/core/progress.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  const available = [];
  for (let t = 0; t < seconds; t += 0.5) available.push(...simulate(game, 0.5).available);
  return available;
};
const status = (game, id) => researchStatus(game, data.researchById[id]);

test('Forschungsdaten: Voraussetzungen, Zeitalter und Freischaltungen verweisen auf Bekanntes', () => {
  for (const r of data.research) {
    assert.ok(data.eraById[r.era], r.id);
    for (const id of r.requires) assert.ok(data.researchById[id], `${r.id} braucht ${id}`);
    if (r.advanceEra) assert.ok(data.eraById[r.advanceEra], r.id);
  }
  for (const b of data.buildings) if (b.unlock) assert.ok(data.researchById[b.unlock.research] || data.tierById[b.unlock.tier], b.id);
});

test('Schreibstube macht aus Holz Forschungspunkte', () => {
  const game = startGame(makeWorld(), data);
  const study = placeBuilding(game, 'study', 4, 2);
  assert.ok(study.ok, study.reason);
  const wood = game.stock.test.wood;
  run(game, data.buildingById.study.production.time - 1);
  assert.equal(game.researchPoints, 0);
  run(game, 1);
  assert.equal(game.researchPoints, 1);
  assert.equal(game.stock.test.wood, wood - 2);
});

test('Forschung wird ab einer Einwohnerzahl verfügbar und bleibt es', () => {
  const game = startGame(makeWorld(), data);
  const house = placeBuilding(game, 'house', 4, 2).building;
  assert.equal(status(game, 'bricks').reason, 'ab 50 Einwohnern');
  house.residents = 50;
  const available = run(game, 0.5).map((r) => r.id);
  assert.deepEqual(available, ['bricks', 'woodworking', 'grain']);
  house.residents = 2;
  run(game, 1);
  assert.equal(status(game, 'bricks').state, 'available', 'bleibt verfügbar, aber Punkte fehlen');
});

test('Erforschen kostet Punkte und schaltet Gebäude frei', () => {
  const game = startGame(makeWorld(), data);
  game.available.push('bricks');
  assert.equal(startResearch(game, 'bricks').reason, 'Forschungspunkte fehlen');
  game.researchPoints = 5;
  const result = startResearch(game, 'bricks');
  assert.deepEqual(result.unlocked.map((t) => t.id), ['church', 'clay_pit', 'brickworks']);
  assert.equal(game.researchPoints, 2);
  assert.equal(canPlace(game, 'brickworks', 4, 2).ok, true);
  assert.equal(startResearch(game, 'bricks').ok, false, 'nicht doppelt');
});

test('Voraussetzungen und Zeitalterwechsel', () => {
  const game = startGame(makeWorld(), data);
  game.available.push(...data.research.map((r) => r.id));
  game.researchPoints = 100;
  assert.match(status(game, 'shipbuilding').reason, /Holzbearbeitung/);
  for (const id of ['woodworking', 'shipbuilding', 'bricks', 'grain']) assert.ok(startResearch(game, id).ok, id);
  assert.equal(game.era, 'medieval');
  assert.equal(startResearch(game, 'early_modern').era.name, 'Frühe Neuzeit');
  assert.equal(game.era, 'early_modern');
});

test('Forschungsstand wird gespeichert', () => {
  const game = startGame(makeWorld(), data);
  game.available.push('bricks');
  game.researchPoints = 7;
  startResearch(game, 'bricks');
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  for (const key of ['era', 'researchPoints', 'researched', 'available', 'unlocked']) assert.deepEqual(loaded[key], game[key], key);
});

test('Brotkette: Weizenfeld, Mühle, Bäckerei; Stufe 2 braucht Brot', () => {
  const game = startGame(makeWorld(), data);
  game.unlocked.push('wheat_farm', 'mill', 'bakery');
  Object.assign(game.stock.test, { wood: 40, bricks: 4 });
  game.coins = 5000;
  for (const [id, x, y] of [['mill', 4, 2], ['bakery', 2, 4]]) assert.ok(placeBuilding(game, id, x, y).ok, id);
  game.stock.test.wheat = 1;
  run(game, 61);
  assert.equal(game.stock.test.bread, 1);
  assert.ok(data.tierById.tier2.needs.some((n) => n.good === 'bread'));
});
