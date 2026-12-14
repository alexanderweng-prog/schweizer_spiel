import test from 'node:test';
import assert from 'node:assert/strict';
import { buildingAt, canPlace, createGame, demolish, placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const newGame = () => startGame(makeWorld(), data);
const stock = (game) => game.stock.test;
const run = (game, seconds, step = 0.5) => {
  for (let t = 0; t < seconds; t += step) simulate(game, step);
};
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type} bei ${x},${y}: ${result.reason}`);
  return result.building;
};
// Weg vom Lager (2,2) nach unten bis (2,5) und weiter nach rechts bis (3,5)
const buildRoad = (game) => [[2, 3], [2, 4], [2, 5], [3, 5]].forEach(([x, y]) => build(game, 'road', x, y));

test('Spielstart: Lager auf dem Startplatz, Startwaren und Startgeld', () => {
  const game = newGame();
  const warehouse = buildingAt(game, 2, 2);
  assert.equal(warehouse.type, 'warehouse');
  assert.equal(warehouse.connected, true);
  assert.equal(stock(game).wood, data.mode.start.goods.wood);
  assert.equal(game.coins, data.mode.start.coins);
});

test('Spielstart auf einer generierten Karte', () => {
  const game = createGame('etappe2', data);
  const t = game.world.territories[0];
  assert.equal(buildingAt(game, t.x + t.start.x, t.y + t.start.y).type, 'warehouse');
});

test('Bauregeln: nicht im Meer, nicht auf belegtem Platz, nur auf passendem Gelände', () => {
  const game = newGame();
  assert.equal(canPlace(game, 'house', 0, 0).ok, false);
  assert.equal(canPlace(game, 'house', 2, 2).reason, 'Platz ist belegt');
  assert.match(canPlace(game, 'fisher', 5, 3).reason, /nicht auf Flachland/);
  assert.equal(canPlace(game, 'fisher', 4, 2).ok, true);
});

test('Bauregeln: Kosten werden geprüft und bezahlt', () => {
  const game = newGame();
  build(game, 'distillery', 5, 3);
  assert.equal(stock(game).wood, 30 - 5);
  assert.equal(game.coins, 1000 - 150);
  game.coins = 10;
  assert.match(canPlace(game, 'distillery', 6, 3).reason, /Es fehlen 140 Münzen/);
});

test('Produktionsgebäude brauchen Rohstoffe in Reichweite', () => {
  const game = newGame();
  assert.equal(canPlace(game, 'woodcutter', 11, 3).ok, false);
  assert.equal(canPlace(game, 'woodcutter', 4, 5).efficiency, 1);
});

test('Wegnetz: Verbindung zum Lager entsteht und geht beim Abreissen verloren', () => {
  const game = newGame();
  const woodcutter = build(game, 'woodcutter', 4, 5);
  assert.equal(woodcutter.connected, false);
  buildRoad(game);
  assert.equal(woodcutter.connected, true);
  assert.ok(demolish(game, 2, 4).ok);
  assert.equal(woodcutter.connected, false);
});

test('Produktion: verbundener Holzfäller liefert Holz, unverbundener nicht', () => {
  const game = newGame();
  const woodcutter = build(game, 'woodcutter', 4, 5);
  const before = stock(game).wood;
  run(game, 20);
  assert.equal(stock(game).wood, before);
  assert.equal(woodcutter.status, 'notConnected');

  buildRoad(game);
  run(game, 15.5);
  assert.equal(stock(game).wood, before + 1);
});

test('Produktion: Brennerei verbraucht Kartoffeln und wartet ohne Eingangsware', () => {
  const game = newGame();
  const distillery = build(game, 'distillery', 3, 2); // direkt neben dem Lager
  stock(game).potatoes = 1;
  run(game, 31);
  assert.equal(stock(game).potatoes, 0);
  assert.equal(stock(game).schnapps, 1);
  run(game, 1);
  assert.equal(distillery.status, 'noInputs');
});

test('Produktion stoppt bei vollem Lager', () => {
  const game = newGame();
  const fisher = build(game, 'fisher', 3, 2);
  stock(game).fish = 50;
  run(game, 1);
  assert.equal(fisher.status, 'storageFull');
});

test('Unterhalt kostet Geld pro Minute', () => {
  const game = newGame();
  build(game, 'distillery', 3, 3);
  const before = game.coins;
  run(game, 60);
  assert.ok(Math.abs(before - 40 - game.coins) < 1e-6);
});

test('Abreissen gibt die Hälfte der Kosten zurück; das letzte Lager bleibt', () => {
  const game = newGame();
  build(game, 'distillery', 3, 3);
  demolish(game, 3, 3);
  assert.equal(game.coins, 1000 - 150 + 75);
  assert.equal(stock(game).wood, 30 - 5 + 2);
  assert.equal(demolish(game, 2, 2).ok, false);
});

test('Gebäude auf Rohstoffkacheln verringern die Effizienz anderer', () => {
  const game = newGame();
  const woodcutter = build(game, 'woodcutter', 4, 5);
  assert.equal(woodcutter.efficiency, 1);
  for (const [x, y] of [[3, 4], [5, 4], [3, 6]]) build(game, 'house', x, y);
  assert.ok(woodcutter.efficiency < 1);
});
