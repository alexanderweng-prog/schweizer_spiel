import test from 'node:test';
import assert from 'node:assert/strict';
import { levelStatus, levelUp, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { taxOf } from '../src/core/money.js';
import { nuisanceOf, taxFactorOf, wellbeingOf, wellbeingRadius } from '../src/core/wellbeing.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData({ wellbeing: true });
const rules = data.rules.wellbeing;
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};
const build = (game, type, x, y, rotated = false) => {
  const result = placeBuilding(game, type, x, y, rotated);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  return result.building;
};

// Haus bei (4,2) direkt am Hafen, Weg in Zeile 4, Platz für Gebäude in den Zeilen 2–3 und ab Zeile 5.
function town({ dataSet = data, era = 'medieval' } = {}) {
  const game = startGame(makeWorld(), dataSet);
  game.era = era;
  game.coins = 100000;
  game.unlocked.push('church', 'tavern', 'foundry', 'sawmill', 'soap_works');
  Object.assign(game.stock.test, { wood: 200, bricks: 200, boards: 200, tools: 50, steel: 50, steam_engine: 10 });
  for (let x = 2; x <= 16; x++) build(game, 'road', x, 4);
  const house = build(game, 'house', 4, 2);
  return { game, house };
}

test('ohne Quellen ist das Wohlbefinden 0 und die Steuern bleiben normal', () => {
  const { game, house } = town();
  run(game, 2);
  assert.equal(house.wellbeing, 0);
  assert.equal(taxFactorOf(game, house), 1);
});

test('eine Kirche in Reichweite gibt einen Steuerbonus', () => {
  const { game, house } = town();
  run(game, 2);
  const before = taxOf(game, house);
  build(game, 'church', 8, 2, true);
  run(game, 2);
  assert.equal(house.wellbeing, data.buildingById.church.wellbeing.value);
  assert.ok(Math.abs(taxOf(game, house) - before * (1 + house.wellbeing * rules.taxPerPoint)) < 1e-9);
});

test('Einrichtungen zählen je Typ nur einmal', () => {
  const { game, house } = town();
  build(game, 'church', 8, 2, true);
  build(game, 'church', 11, 2, true);
  run(game, 2);
  assert.equal(house.wellbeing, data.buildingById.church.wellbeing.value);
});

test('die Gaststätte wirkt nur, wenn sie Bier hat', () => {
  const { game, house } = town();
  game.stock.test.beer = 0;
  const tavern = build(game, 'tavern', 8, 2);
  run(game, 4);
  assert.equal(tavern.status, 'noInputs');
  assert.equal(house.wellbeing, 0);
  game.stock.test.beer = 10;
  run(game, 4);
  assert.equal(tavern.status, 'working');
  assert.equal(house.wellbeing, data.buildingById.tavern.wellbeing.value);
  assert.ok(game.stock.test.beer < 10);
});

test('Betriebe stören je nach Zeitalter, jeder Betrieb zählt', () => {
  const medieval = nuisanceOf({ data, era: 'medieval' }, 'sawmill').value;
  const industrial = nuisanceOf({ data, era: 'industrial' }, 'sawmill').value;
  assert.ok(industrial < medieval, 'später stört derselbe Betrieb mehr');
  assert.equal(nuisanceOf({ data, era: 'medieval' }, 'house'), null);

  const { game, house } = town({ era: 'industrial' });
  build(game, 'sawmill', 6, 2);
  build(game, 'sawmill', 8, 2);
  run(game, 2);
  assert.equal(house.wellbeing, 2 * industrial);
  assert.ok(taxFactorOf(game, house) < 1);
  game.era = 'medieval';
  run(game, 2);
  assert.equal(house.wellbeing, 2 * medieval);
});

test('Kirche und Störung heben sich auf; Aufschlüsselung je Typ', () => {
  const { game, house } = town({ era: 'early_modern' });
  build(game, 'sawmill', 6, 2);
  build(game, 'church', 8, 2, true);
  run(game, 2);
  const result = wellbeingOf(game, house);
  assert.deepEqual(result.parts.map((p) => p.type).sort(), ['church', 'sawmill']);
  assert.equal(result.value, data.buildingById.church.wellbeing.value + nuisanceOf(game, 'sawmill').value);
});

test('Bonus und Abzug sind begrenzt', () => {
  const { game, house } = town();
  house.connected = true;
  const factor = (w) => {
    house.wellbeing = w;
    return taxFactorOf(game, house);
  };
  assert.equal(factor(1000), 1 + rules.maxTaxBonus);
  assert.equal(factor(-1000), 1 - rules.maxTaxMalus);
});

test('bei sehr schlechtem Wohlbefinden ziehen Bewohner aus', () => {
  const { game, house } = town({ era: 'industrial' });
  Object.assign(game.stock.test, { fish: 1000, schnapps: 1000 });
  run(game, 200);
  const full = house.residents;
  assert.ok(full > 2);
  build(game, 'soap_works', 6, 2);
  build(game, 'soap_works', 8, 2);
  run(game, 2);
  assert.ok(house.wellbeing <= rules.exodusAt, `Wohlbefinden ${house.wellbeing}`);
  run(game, 400);
  assert.equal(house.residents, 1);
});

test('ohne Wohlbefinden (Tests ohne Schalter) bleiben die Steuern unverändert', () => {
  const plain = loadData();
  const { game, house } = town({ dataSet: plain, era: 'industrial' });
  build(game, 'sawmill', 8, 2);
  run(game, 2);
  assert.equal(taxFactorOf(game, house), 1);
});

test('Tierhaltung stört, Ackerbau und Alp nicht', () => {
  const game = { data, era: 'industrial' };
  assert.ok(nuisanceOf(game, 'pig_farm').value < 0);
  assert.ok(nuisanceOf(game, 'sheep_farm').value < 0);
  for (const id of ['wheat_farm', 'potato_farm', 'hop_farm', 'alp']) assert.equal(nuisanceOf(game, id), null, id);
});

test('Marktplatz hebt das Wohlbefinden; ausgebaut zum Warenhaus erst in der Industrialisierung und stärker', () => {
  const { game, house } = town();
  game.unlocked.push('marketplace');
  const market = build(game, 'marketplace', 8, 5);
  run(game, 2);
  const base = data.buildingById.marketplace;
  assert.equal(house.wellbeing, base.wellbeing.value);
  assert.match(levelStatus(game, market).reason, /Industrialisierung/);
  game.era = 'industrial';
  Object.assign(game.stock.test, { windows: 10 });
  assert.ok(levelUp(game, market).ok);
  run(game, 2);
  assert.equal(house.wellbeing, base.levels[0].wellbeing.value);
  assert.equal(wellbeingRadius(game, 'marketplace', market), base.levels[0].wellbeing.radius);
});

test('Badehaus wirkt nur, solange es Holz hat', () => {
  const { game, house } = town();
  game.unlocked.push('bathhouse');
  build(game, 'bathhouse', 8, 2);
  game.stock.test.wood = 0;
  run(game, 5);
  assert.equal(house.wellbeing, 0);
  game.stock.test.wood = 50;
  run(game, 5);
  assert.equal(house.wellbeing, data.buildingById.bathhouse.wellbeing.value);
});
