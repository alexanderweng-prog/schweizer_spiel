import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, demolish, placeBuilding, startGame, storageCapacity, territoryBlock } from '../src/core/game.js';
import { dockedAt } from '../src/core/trade.js';
import { dockSpot } from '../src/core/route.js';
import { loadData } from './helpers.js';
import { makeArchipelago, makeWorld } from './testMap.js';

const data = loadData();
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type} bei ${x},${y}: ${result.reason}`);
  return result.building;
};
// Schiff ohne Fahrt an eine Stelle setzen.
const park = (ship, x, y) => Object.assign(ship, { x: x + 0.5, y: y + 0.5, path: [] });

test('pro Insel nur ein Hafen; der Hafen lässt sich nicht abreissen', () => {
  const game = startGame(makeWorld(), data);
  game.coins = 10000;
  assert.equal(canPlace(game, 'harbor', 10, 2).reason, 'Pro Insel ist nur ein Hafen möglich');
  assert.equal(demolish(game, 2, 2).reason, 'Der Hafen kann nicht abgerissen werden');
});

test('Lager erhöhen die Lagerkapazität und lassen sich abreissen', () => {
  const game = startGame(makeWorld(), data);
  assert.equal(storageCapacity(game, 'test'), 50);
  build(game, 'warehouse', 4, 2);
  assert.equal(storageCapacity(game, 'test'), 100);
  assert.ok(demolish(game, 4, 2).ok);
  assert.equal(storageCapacity(game, 'test'), 50);
});

test('auf einer Insel ohne Hafen kein Lager', () => {
  const game = startGame(makeArchipelago(), data);
  game.discovered.push('zweite');
  assert.match(canPlace(game, 'warehouse', 26, 3).reason, /Zuerst einen Hafen/);
});

test('Anlegestelle: nur an der Küste; mit Wegverbindung legen Schiffe dort an', () => {
  const game = startGame(makeWorld(), data);
  game.coins = 10000;
  const boat = game.transports[0];
  assert.match(canPlace(game, 'dock', 15, 3).reason, /nicht auf Flachland/);
  build(game, 'dock', 15, 2);
  park(boat, 15, 0);
  assert.equal(dockedAt(game, boat), null, 'ohne Weg kein Anlegen');
  for (let x = 4; x <= 15; x++) build(game, 'road', x, 3);
  assert.equal(dockedAt(game, boat).territory.id, 'test');
  const spot = dockSpot(game, 'test', 'ship', boat);
  assert.ok(Math.abs(spot.x - 15) <= 4, `nächster Anlegepunkt ist die Anlegestelle: ${spot.x}`);
  park(boat, 3, 0);
  assert.ok(Math.abs(dockSpot(game, 'test', 'ship', boat).x - 3) <= 4, 'von Westen her der Hafen');
});

test('Bauleisten-Hinweis: zweiter Hafen und fehlende Vorkommen auf dieser Insel', () => {
  const game = startGame(makeWorld(), data);
  const block = (id) => territoryBlock(game, data.buildingById[id], 'test');
  assert.equal(block('harbor'), 'Diese Insel hat schon einen Hafen');
  assert.equal(block('iron_mine'), 'Kein Eisenvorkommen auf Testinsel');
  assert.equal(block('woodcutter'), null);
  assert.equal(block('sawmill'), null);
});
