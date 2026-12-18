import test from 'node:test';
import assert from 'node:assert/strict';
import { demolish, levelName, storageCapacity, levelStatus, levelUp, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { buildTime, route } from '../src/core/logistics.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

// Testkarte: Hafen bei (2,2), Weg auf Zeile 4, Wald x3–8 / Zeilen 5–8, Acker x11–15.
const data = loadData({ logistics: true });
const run = (game, seconds, step = 0.25) => {
  for (let t = 0; t < seconds; t += step) simulate(game, step);
};
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type} bei ${x},${y}: ${result.reason}`);
  return result.building;
};
function newGame() {
  const game = startGame(makeWorld(), data);
  for (let x = 2; x <= 16; x++) build(game, 'road', x, 4);
  return game;
}
// Läuft, bis alle Baustellen fertig sind (höchstens `limit` Sekunden).
function finishSites(game, limit = 200) {
  for (let t = 0; t < limit && game.buildings.some((b) => b.site); t += 0.25) simulate(game, 0.25);
  assert.ok(!game.buildings.some((b) => b.site), 'alle Baustellen fertig');
}

test('Bauen setzt eine Baustelle: Material wird geliefert, dann läuft die Bauzeit', () => {
  const game = newGame();
  const wood = game.stock.test.wood;
  const house = build(game, 'house', 14, 2);
  assert.ok(house.site, 'Baustelle');
  assert.equal(house.residents, 0);
  assert.equal(game.stock.test.wood, wood, 'Material ist noch im Lager');
  run(game, 1);
  assert.equal(game.stock.test.wood, wood - 2, 'ein Karren hat das Holz geladen');
  assert.ok(game.carts.some((c) => c.cargo?.good === 'wood'));
  assert.ok(house.site, 'noch nicht fertig: Karren ist unterwegs');
  finishSites(game);
  assert.equal(house.residents, data.tierById.tier1.baseResidents);
  assert.ok(buildTime(game, data.buildingById.house) >= data.rules.logistics.minBuildSeconds);
});

test('Fehlt Material, wartet die Baustelle', () => {
  const game = newGame();
  game.stock.test.wood = 0;
  const house = build(game, 'house', 14, 2);
  run(game, 30);
  assert.ok(house.site, 'wartet');
  assert.equal(house.site.progress, 0);
  game.stock.test.wood = 5;
  finishSites(game);
  assert.equal(game.stock.test.wood, 3);
});

test('Wege stehen sofort, Münzen werden sofort bezahlt', () => {
  const game = newGame();
  assert.ok(!game.buildings.some((b) => b.site), 'Wege ohne Baustelle');
  const coins = game.coins;
  const cutter = build(game, 'woodcutter', 4, 5);
  assert.ok(cutter.site);
  assert.equal(game.coins, coins - data.buildingById.woodcutter.cost.coins);
});

test('Betrieb legt Waren ins Ausgangslager, Karren bringen sie in den Vorrat', () => {
  const game = newGame();
  const cutter = build(game, 'woodcutter', 4, 5);
  finishSites(game);
  const wood = game.stock.test.wood;
  run(game, 16);
  assert.ok((cutter.output.wood || 0) + game.stock.test.wood > wood, 'Holz entsteht');
  run(game, 200);
  assert.ok(game.stock.test.wood > wood + 5, `Holz kommt im Vorrat an (${game.stock.test.wood})`);
  assert.ok(cutter.output.wood < data.rules.logistics.outputStore, 'Ausgangslager wird geleert');
});

test('Ohne Abholung füllt sich das Ausgangslager und der Betrieb steht', () => {
  const game = newGame();
  const cutter = build(game, 'woodcutter', 4, 5);
  finishSites(game);
  game.carts = [];
  const home = game.buildings.find((b) => b.type === 'harbor');
  data.buildingById.harbor.carts = 0; // keine Karren mehr
  try {
    run(game, 15 * 8);
    assert.equal(cutter.status, 'outputFull');
    assert.equal(cutter.output.wood, data.rules.logistics.outputStore);
  } finally {
    data.buildingById.harbor.carts = 3;
  }
  assert.ok(home);
});

test('Zutaten werden zum Betrieb gebracht', () => {
  const game = newGame();
  game.unlocked.push('sawmill');
  game.stock.test.wood = 30;
  const mill = build(game, 'sawmill', 11, 2);
  finishSites(game);
  run(game, 60);
  assert.ok((mill.input?.wood || 0) + (mill.output?.boards || 0) + game.stock.test.boards > 0, 'Holz kam an, Bretter entstehen');
  run(game, 120);
  assert.ok(game.stock.test.boards >= 1, `Bretter im Vorrat (${game.stock.test.boards})`);
});

test('Baustelle bekommt Material direkt vom Betrieb, wenn das Lager leer ist', () => {
  const game = newGame();
  const cutter = build(game, 'woodcutter', 4, 5);
  finishSites(game);
  game.stock.test.wood = 0;
  cutter.output = { wood: 4 };
  const house = build(game, 'house', 9, 2);
  run(game, 0.5);
  const carrying = game.carts.find((c) => c.legs.some((l) => l.to === cutter.id && l.action === 'load'));
  assert.ok(carrying, 'ein Karren holt beim Holzfäller');
  finishSites(game);
  assert.ok(!house.site);
  assert.equal(game.stock.test.wood, 0, 'nichts lief über das Lager');
});

test('Abriss einer Baustelle erstattet Münzen und Geliefertes', () => {
  const game = newGame();
  const coins = game.coins;
  const cutter = build(game, 'woodcutter', 4, 5);
  assert.ok(demolish(game, cutter.x, cutter.y).ok);
  assert.equal(game.coins, coins);
  const wood = game.stock.test.wood;
  const house = build(game, 'house', 14, 2);
  house.site.delivered.wood = 2;
  game.stock.test.wood -= 2;
  assert.ok(demolish(game, house.x, house.y).ok);
  assert.equal(game.stock.test.wood, wood);
});

test('Wegsuche: Karren fahren nur über Wege', () => {
  const game = newGame();
  const harbor = game.buildings.find((b) => b.type === 'harbor');
  const house = build(game, 'house', 14, 2);
  const path = route(game, harbor, house);
  assert.ok(path && path.length > 5);
  const far = build(game, 'house', 9, 7); // mitten im Wald, ohne Weg
  assert.equal(route(game, harbor, far), null);
});

test('Spielstand mit Baustellen und Karren', () => {
  const game = newGame();
  build(game, 'house', 14, 2);
  run(game, 2);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.deepEqual(loaded.carts, game.carts);
  assert.deepEqual(loaded.buildings.find((b) => b.type === 'house').site, game.buildings.find((b) => b.type === 'house').site);
  finishSites(loaded);
  const old = serialize(game);
  old.version = 11;
  delete old.carts;
  assert.ok(deserialize(old, data, game.world), 'Version 11 lädt');
});

test('Lager lassen sich zweimal ausbauen und bekommen mehr Karren', () => {
  const game = newGame();
  const wh = build(game, 'warehouse', 14, 2);
  finishSites(game);
  run(game, 1);
  const carts = () => game.carts.filter((c) => c.home === wh.id).length;
  assert.equal(carts(), 2);
  const base = storageCapacity(game, 'test');
  const stock = game.stock.test;
  stock.boards = 0;
  assert.match(levelStatus(game, wh).reason, /Es fehlen/);
  Object.assign(stock, { boards: 20, bricks: 20, tools: 10 });
  game.coins = 5000;
  assert.ok(levelUp(game, wh).ok);
  assert.equal(wh.level, 1);
  assert.equal(levelName(game, wh), 'Grosses Lager');
  assert.equal(stock.boards, 14, 'Material bezahlt');
  run(game, 1);
  assert.equal(carts(), 3);
  assert.equal(storageCapacity(game, 'test'), base + 25, 'mehr Lagerplatz');
  assert.ok(levelUp(game, wh).ok);
  run(game, 1);
  assert.equal(carts(), 4);
  assert.equal(storageCapacity(game, 'test'), base + 50);
  assert.match(levelStatus(game, wh).reason, /Höchste Ausbaustufe/);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.equal(loaded.buildings.find((b) => b.id === wh.id).level, 2);
});

test('Abreissen gibt Ein-/Ausgangslager und einen Teil der Ausbaukosten zurück', () => {
  const game = newGame();
  const stock = game.stock.test;
  const wh = build(game, 'warehouse', 14, 2);
  finishSites(game);
  Object.assign(stock, { boards: 20, bricks: 20 });
  game.coins = 5000;
  assert.ok(levelUp(game, wh).ok);
  const boards = stock.boards;
  const coins = game.coins;
  assert.ok(demolish(game, 14, 2).ok);
  const share = data.rules.refundShare;
  assert.equal(stock.boards, boards + Math.trunc(6 * share), 'Ausbaumaterial anteilig zurück');
  assert.equal(game.coins, coins + Math.trunc(200 * share) + Math.trunc(300 * share));

  const cutter = build(game, 'woodcutter', 3, 5);
  finishSites(game);
  cutter.output = { wood: 3 };
  const wood = stock.wood;
  assert.ok(demolish(game, 3, 5).ok);
  assert.equal(stock.wood, wood + 3, 'Holz im Ausgangslager geht in den Vorrat');
});
