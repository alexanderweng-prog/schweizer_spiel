import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { targetResidents, upgradeStatus } from '../src/core/population.js';
import { activeServices, serviceWorks } from '../src/core/services.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  return result.building;
};

// Bürgerhaus bei (4,2) mit allen Waren; Weg in Zeile 4.
function town() {
  const game = startGame(makeWorld(), data);
  game.coins = 100000;
  Object.assign(game.stock.test, { wood: 200, bricks: 200, boards: 200, windows: 20, fish: 500, schnapps: 500, bread: 500, paper: 100, soap: 100 });
  for (let x = 2; x <= 16; x++) build(game, 'road', x, 4);
  const house = build(game, 'house', 4, 2);
  house.tier = 'tier2';
  for (const n of data.tierById.tier2.needs) house.satisfaction[n.good] = 1;
  return { game, house };
}

test('Arbeiter und höhere Stufen brauchen Rum statt Schnaps', () => {
  for (const id of ['tier3', 'tier4', 'tier5']) {
    const goods = data.tierById[id].needs.map((n) => n.good);
    assert.ok(goods.includes('rum') && !goods.includes('schnapps'), id);
  }
  assert.ok(data.tierById.tier2.needs.some((n) => n.good === 'schnapps'), 'Bürger trinken weiter Schnaps');
});

test('Einrichtungen zählen erst, wenn sie freigeschaltet sind', () => {
  const { game, house } = town();
  run(game, 1);
  assert.deepEqual(activeServices(game, data.tierById.tier2), []);
  assert.equal(targetResidents(game, house), data.tierById.tier2.maxResidents);
  game.unlocked.push('doctor');
  game.researched.push('mining');
  run(game, 1);
  assert.ok(targetResidents(game, house) < data.tierById.tier2.maxResidents, 'ohne Arztpraxis weniger Bewohner');
  assert.match(upgradeStatus(game, house).reason, /Braucht Arztpraxis auf der Insel/);
});

test('Eine arbeitende Arztpraxis in Reichweite erfüllt das Bedürfnis, eine stillgelegte nicht', () => {
  const { game, house } = town();
  game.unlocked.push('doctor', 'school', 'paper_mill');
  const doctor = build(game, 'doctor', 7, 2);
  run(game, 2);
  assert.equal(house.services.health, true);
  assert.equal(house.services.education, false);
  assert.ok(game.stock.test.schnapps < 500, 'die Arztpraxis verbraucht Schnaps');
  doctor.paused = true;
  run(game, 1);
  assert.equal(house.services.health, false);
});

test('Das Krankenhaus ersetzt die Arztpraxis; Handwerker brauchen das Krankenhaus', () => {
  const { game, house } = town();
  game.unlocked.push('doctor', 'hospital');
  build(game, 'hospital', 8, 5);
  run(game, 2);
  assert.equal(house.services.health, true);
  assert.deepEqual(data.tierById.tier4.services.map((s) => s.buildings), [['hospital'], ['university'], ['police_station']]);
});

test('Kartoffeln wachsen auf Flachland ohne Acker und auf Weide am Hang', () => {
  const rows = [
    '~~~~~~~~~~~~~~~',
    '~cSccccccccccc~',
    '~c...hhhwww...c',
    '~c...hhhwww...c',
    '~c...hhhwww...c',
    '~ccccccccccccc~',
    '~~~~~~~~~~~~~~~',
  ];
  const game = startGame(makeWorld(rows), data);
  game.coins = 1000;
  game.stock.test.wood = 50;
  assert.ok(canPlace(game, 'potato_farm', 11, 2).ok, canPlace(game, 'potato_farm', 11, 2).reason);
  assert.match(canPlace(game, 'potato_farm', 5, 2).reason, /nicht auf Hang/);
  assert.ok(canPlace(game, 'potato_farm', 8, 2).ok, 'Weide am Hang');
});

test('Handwerker brauchen Arztpraxis und Schule, bis Krankenhaus und Universität erforscht sind', () => {
  const { game } = town();
  const tier4 = data.tierById.tier4;
  game.unlocked.push('doctor', 'school');
  assert.deepEqual(activeServices(game, tier4).map((s) => s.name), ['Arztpraxis', 'Schule']);
  game.unlocked.push('hospital');
  assert.deepEqual(activeServices(game, tier4).map((s) => s.name), ['Krankenhaus', 'Schule']);
  game.unlocked.push('university');
  assert.deepEqual(activeServices(game, tier4).map((s) => s.name), ['Krankenhaus', 'Universität']);
});

test('Für den Aufstieg reicht eine arbeitende Einrichtung auf der Insel; die Reichweite zählt für die Bewohner', () => {
  const { game, house } = town();
  game.unlocked.push('doctor');
  game.researched.push('mining');
  game.data = { ...data, buildingById: { ...data.buildingById, doctor: { ...data.buildingById.doctor, service: { radius: 2 } } } };
  const doctor = build(game, 'doctor', 14, 2);
  run(game, 2);
  assert.ok(serviceWorks(game, doctor), 'Arztpraxis arbeitet');
  assert.equal(house.services.health, false, 'ausser Reichweite');
  assert.equal(house.servicesIsland.health, true, 'auf der Insel');
  assert.ok(targetResidents(game, house) < data.tierById.tier2.maxResidents, 'ausser Reichweite weniger Bewohner');
  house.residents = targetResidents(game, house);
  game.stock.test.tools = 10;
  assert.ok(upgradeStatus(game, house).ok, upgradeStatus(game, house).reason);
  doctor.paused = true;
  run(game, 1);
  assert.match(upgradeStatus(game, house).reason, /Braucht Arztpraxis auf der Insel/);
});
