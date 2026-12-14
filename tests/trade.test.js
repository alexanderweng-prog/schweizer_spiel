import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, placeBuilding, settleFrom, settleTargets, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { sendTransport } from '../src/core/transport.js';
import { dockedAt, loadGood, unloadGood } from '../src/core/trade.js';
import { loadData } from './helpers.js';
import { makeArchipelago } from './testMap.js';

const data = loadData();
const TRADER = { owner: 'trader', trader: { name: 'Händler', sells: { clay: 8 }, buys: { fish: 4 } } };

function sail(game, boat, x, y) {
  assert.ok(sendTransport(game, boat, x, y).ok);
  for (let t = 0; t < 120; t += 0.5) simulate(game, 0.5);
}
function setup(second) {
  const game = startGame(makeArchipelago(second), data);
  return { game, boat: game.transports[0] };
}

test('das Startboot liegt am Lager an', () => {
  const { game, boat } = setup();
  assert.equal(dockedAt(game, boat).territory.id, 'test');
});

test('laden und entladen am eigenen Lager, begrenzt durch Vorrat und Laderaum', () => {
  const { game, boat } = setup();
  assert.equal(loadGood(game, boat, 'wood', 5).moved, 5);
  assert.equal(game.stock.test.wood, 25);
  assert.equal(loadGood(game, boat, 'wood', 100).moved, 15, 'Boot fasst 20');
  assert.equal(unloadGood(game, boat, 'wood', 8).moved, 8);
  assert.deepEqual(boat.cargo, { wood: 12 });
  assert.equal(loadGood(game, boat, 'bricks', 5).ok, false, 'kein Vorrat');
});

test('unterwegs kann nicht geladen werden', () => {
  const { game, boat } = setup();
  sendTransport(game, boat, 30, 10);
  assert.equal(loadGood(game, boat, 'wood', 5).ok, false);
});

test('auf einer fremden Insel ohne Lager darf nur ein Lager gegründet werden', () => {
  const { game, boat } = setup();
  sail(game, boat, 27, 0); // vor die zweite Insel
  assert.ok(game.discovered.includes('zweite'));
  assert.match(canPlace(game, 'house', 26, 4).reason, /Zuerst ein Lager/);
});

test('Lager gründen: Baumaterial kommt aus dem Schiff, Münzen aus der Kasse', () => {
  const { game, boat } = setup();
  loadGood(game, boat, 'wood', 10);
  sail(game, boat, 27, 0);
  const coins = game.coins;
  const result = placeBuilding(game, 'warehouse', 26, 3);
  assert.ok(result.ok, result.reason);
  assert.equal(boat.cargo.wood || 0, 0, '10 Holz verbraucht');
  assert.equal(game.coins, coins - 200);
  assert.equal(game.stock.zweite.wood, 0, 'neue Insel hat eigenen, leeren Vorrat');
  assert.equal(dockedAt(game, boat).territory.id, 'zweite');
  assert.equal(unloadGood(game, boat, 'wood', 1).ok, false);
});

test('ohne Schiff in der Nähe oder ohne Ladung kein Lager', () => {
  const { game, boat } = setup();
  game.discovered.push('zweite');
  assert.match(canPlace(game, 'warehouse', 26, 3).reason, /Schiff muss in der Nähe/);
  sail(game, boat, 27, 0);
  assert.match(canPlace(game, 'warehouse', 26, 3).reason, /Es fehlen 10 Holz/);
});

test('Lager vom Schiff aus gründen: sucht selbst einen Platz, nennt sonst den Grund', () => {
  const { game, boat } = setup();
  sail(game, boat, 27, 0);
  assert.deepEqual(settleTargets(game, boat).map((t) => t.id), ['zweite']);
  assert.match(settleFrom(game, boat).reason, /Es fehlen 10 Holz/);
  boat.cargo.wood = 10;
  const result = settleFrom(game, boat);
  assert.ok(result.ok, result.reason);
  assert.equal(result.building.territoryId, 'zweite');
  assert.deepEqual(settleTargets(game, boat), [], 'jetzt besiedelt');
});

test('unentdeckte Inseln können nicht bebaut werden', () => {
  const { game } = setup();
  assert.match(canPlace(game, 'warehouse', 26, 3).reason, /nicht entdeckt/);
});

test('beim Händler kaufen und verkaufen zu festen Preisen', () => {
  const { game, boat } = setup(TRADER);
  loadGood(game, boat, 'fish', 10);
  sail(game, boat, 25, 0); // vor den Händlerposten bei (26,3)
  assert.equal(dockedAt(game, boat).trader, true);
  const coins = game.coins;
  assert.equal(unloadGood(game, boat, 'fish', 10).moved, 10);
  assert.ok(Math.abs(game.coins - (coins + 40)) < 1e-6);
  assert.equal(loadGood(game, boat, 'clay', 5).moved, 5);
  assert.ok(Math.abs(game.coins - (coins + 40 - 40)) < 1e-6);
  assert.equal(loadGood(game, boat, 'wood', 1).ok, false, 'verkauft er nicht');
  game.coins = 10;
  assert.equal(loadGood(game, boat, 'clay', 5).moved, 1, 'nur so viel, wie Geld da ist');
});

test('die Händlerinsel kann nicht bebaut werden', () => {
  const { game, boat } = setup(TRADER);
  loadGood(game, boat, 'wood', 10);
  sail(game, boat, 25, 0);
  assert.match(canPlace(game, 'warehouse', 27, 3).reason, /gehört nicht dir/);
});
