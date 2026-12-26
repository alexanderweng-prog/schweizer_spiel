import test from 'node:test';
import assert from 'node:assert/strict';
import { buildingAt, buildingCount, canPlace, createGame, demolish, placeBuilding, startGame } from '../src/core/game.js';
import { productionRate, simulate } from '../src/core/economy.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

// Aufbau auf der Testkarte (linke obere Ecken):
// Hafen 2×2 bei (2,2), Weg auf Zeile 4, Fischer (4,2), Holzfäller (4,5), Kartoffelfeld (11,5)
const data = loadData();
const newGame = () => startGame(makeWorld(), data);
const stock = (game) => game.stock.test;
const run = (game, seconds, step = 0.5) => {
  for (let t = 0; t < seconds; t += step) simulate(game, step);
};
const build = (game, type, x, y, rotated = false) => {
  const result = placeBuilding(game, type, x, y, rotated);
  assert.ok(result.ok, `${type} bei ${x},${y}: ${result.reason}`);
  return result.building;
};
const buildRoad = (game, fromX = 2, toX = 16) => {
  for (let x = fromX; x <= toX; x++) build(game, 'road', x, 4);
};

test('Spielstart: Hafen auf dem Startplatz, Startwaren und Startgeld', () => {
  const game = newGame();
  const harbor = buildingAt(game, 2, 2);
  assert.equal(harbor.type, 'harbor');
  assert.deepEqual([harbor.x, harbor.y, harbor.w, harbor.h], [2, 2, 2, 2]);
  assert.equal(buildingAt(game, 3, 3), harbor, 'alle 4 Kacheln gehören zum Hafen');
  assert.equal(stock(game).wood, data.mode.start.goods.wood);
  assert.equal(game.coins, data.mode.start.coins);
});

for (let s = 0; s < 10; s++) {
  test(`Spielstart auf generierter Karte ${s}: Hafen in Startnähe`, () => {
    const game = createGame(`start-${s}`, data);
    const t = game.world.territories[0];
    const harbor = game.buildings[0];
    assert.equal(harbor.type, 'harbor');
    assert.ok(Math.abs(harbor.x - (t.x + t.start.x)) <= 8 && Math.abs(harbor.y - (t.y + t.start.y)) <= 8);
  });
}

test('Bauregeln: nur auf Land, nicht auf belegtem Platz, ganze Grundfläche zählt', () => {
  const game = newGame();
  assert.equal(canPlace(game, 'house', 0, 0).ok, false);
  assert.equal(canPlace(game, 'house', 1, 1).ok, false, 'teilweise im Meer');
  assert.equal(canPlace(game, 'house', 3, 3).reason, 'Platz ist belegt', 'überlappt den Hafen');
  assert.equal(canPlace(game, 'house', 4, 3).ok, true);
});

test('Fischer muss an der Küste liegen', () => {
  const game = newGame();
  assert.match(canPlace(game, 'fisher', 4, 5).reason, /muss an Küste liegen/);
  assert.equal(canPlace(game, 'fisher', 4, 2).ok, true);
});

test('Drehen tauscht Breite und Höhe', () => {
  const game = newGame();
  const upright = build(game, 'distillery', 10, 5);
  assert.deepEqual([upright.w, upright.h], [2, 3]);
  const rotated = build(game, 'distillery', 7, 2, true);
  assert.deepEqual([rotated.w, rotated.h], [3, 2]);
  assert.equal(buildingAt(game, 9, 3), rotated);
  assert.equal(buildingAt(game, 7, 4), null);
});

test('Bauregeln: Kosten werden geprüft und bezahlt', () => {
  const game = newGame();
  build(game, 'distillery', 7, 2, true);
  assert.equal(stock(game).wood, 30 - 5);
  assert.equal(game.coins, 1000 - 150);
  game.coins = 10;
  assert.match(canPlace(game, 'distillery', 10, 5).reason, /Es fehlen 140 Münzen/);
});

test('Gebäude ohne Münzkosten gehen auch bei Schulden, mit und ohne Baustellen', () => {
  for (const logistics of [false, true]) {
    const game = startGame(makeWorld(), loadData({ logistics }));
    game.coins = -1304;
    assert.equal(canPlace(game, 'house', 4, 2).ok, true, `Logistik ${logistics}`);
    assert.match(canPlace(game, 'distillery', 10, 5).reason, /Münzen/);
  }
});

test('Produktionsgebäude brauchen Rohstoffe in Reichweite, gemessen vom Gebäuderand', () => {
  const game = newGame();
  assert.equal(canPlace(game, 'woodcutter', 14, 2).ok, false);
  assert.equal(canPlace(game, 'woodcutter', 4, 5).efficiency, 1);
  assert.equal(canPlace(game, 'potato_farm', 11, 5).efficiency, 1);
});

test('Wegnetz: Verbindung zum Lager entsteht und geht beim Abreissen verloren', () => {
  const game = newGame();
  const woodcutter = build(game, 'woodcutter', 4, 5);
  assert.equal(woodcutter.connected, false);
  buildRoad(game, 2, 5);
  assert.equal(woodcutter.connected, true);
  assert.ok(demolish(game, 3, 4).ok);
  assert.equal(woodcutter.connected, false);
});

test('Gebäude direkt am Lager sind ohne Weg verbunden', () => {
  const game = newGame();
  assert.equal(build(game, 'fisher', 4, 2).connected, true);
});

test('Produktion: verbundener Holzfäller liefert Holz, unverbundener nicht', () => {
  const game = newGame();
  const woodcutter = build(game, 'woodcutter', 4, 5);
  const before = stock(game).wood;
  run(game, 20);
  assert.equal(stock(game).wood, before);
  assert.equal(woodcutter.status, 'notConnected');

  buildRoad(game, 2, 5);
  run(game, 15.5);
  assert.equal(stock(game).wood, before + 1);
});

test('Produktion: Brennerei verbraucht Kartoffeln und wartet ohne Eingangsware', () => {
  const game = newGame();
  buildRoad(game);
  const distillery = build(game, 'distillery', 7, 2, true);
  stock(game).potatoes = 1;
  run(game, 31);
  assert.equal(stock(game).potatoes, 0);
  assert.equal(stock(game).schnapps, 1);
  run(game, 1);
  assert.equal(distillery.status, 'noInputs');
});

test('Produktion stoppt bei vollem Lager', () => {
  const game = newGame();
  const fisher = build(game, 'fisher', 4, 2);
  stock(game).fish = 50;
  run(game, 1);
  assert.equal(fisher.status, 'storageFull');
});

test('Unterhalt kostet Geld pro Minute; stillstehende Betriebe zahlen weniger', () => {
  const game = newGame();
  const cutter = build(game, 'woodcutter', 3, 4);
  assert.ok(cutter.connected);
  let before = game.coins;
  run(game, 60);
  assert.equal(cutter.status, 'working');
  assert.ok(Math.abs(before - data.buildingById.woodcutter.upkeep - game.coins) < 1e-6);

  const idle = newGame();
  const still = build(idle, 'distillery', 10, 5); // ohne Weg und ohne Kartoffeln
  before = idle.coins;
  run(idle, 60);
  assert.notEqual(still.status, 'working');
  const expected = data.buildingById.distillery.upkeep * data.rules.idleUpkeepShare;
  assert.ok(Math.abs(before - expected - idle.coins) < 0.5, `${before - idle.coins}`);
});

test('Abreissen über eine beliebige Kachel der Grundfläche; halbe Kosten zurück; der Hafen bleibt', () => {
  const game = newGame();
  build(game, 'distillery', 10, 5);
  assert.ok(demolish(game, 11, 7).ok);
  assert.equal(buildingAt(game, 10, 5), null);
  assert.equal(game.coins, 1000 - 150 + 75);
  assert.equal(stock(game).wood, 30 - 5 + 2);
  assert.equal(demolish(game, 3, 3).ok, false);
});

test('Gebäude auf Rohstoffkacheln verringern die Effizienz anderer', () => {
  const game = newGame();
  const woodcutter = build(game, 'woodcutter', 4, 5);
  assert.equal(woodcutter.efficiency, 1);
  build(game, 'house', 6, 5);
  build(game, 'house', 2, 7);
  assert.ok(woodcutter.efficiency < 1);
});

test('Leistung pro Minute: voll und jetzt', () => {
  const game = newGame();
  buildRoad(game);
  const distillery = build(game, 'distillery', 7, 2, true);
  stock(game).potatoes = 5;
  run(game, 1);
  const rate = productionRate(game, distillery);
  assert.equal(rate.outputs.schnapps, 2.5); // 1 Schnaps je 24 s
  assert.equal(rate.inputs.potatoes, 2.5);
  assert.equal(rate.factor, 1);
  distillery.paused = true;
  assert.equal(productionRate(game, distillery).factor, 0);
});

test('Bauleiste: Anzahl der Gebäude eines Typs auf der Insel, fertig und im Bau', () => {
  const game = newGame();
  assert.deepEqual(buildingCount(game, 'harbor', 'test'), { built: 1, sites: 0 });
  assert.deepEqual(buildingCount(game, 'woodcutter', 'test'), { built: 0, sites: 0 });
  build(game, 'woodcutter', 4, 5);
  game.buildings.at(-1).site = { needs: {} };
  build(game, 'woodcutter', 6, 5);
  assert.deepEqual(buildingCount(game, 'woodcutter', 'test'), { built: 1, sites: 1 });
  assert.deepEqual(buildingCount(game, 'woodcutter', 'other'), { built: 0, sites: 0 });
});
