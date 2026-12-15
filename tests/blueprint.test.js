import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { blueprintCost, checkBlueprint, copyArea, placeBlueprint, rotateBlueprint } from '../src/core/blueprint.js';
import { loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();

function gameWithGroup() {
  const game = startGame(makeWorld(), data);
  game.coins = 10000;
  game.stock.test.wood = 40;
  for (let x = 4; x <= 7; x++) assert.ok(placeBuilding(game, 'road', x, 4).ok);
  assert.ok(placeBuilding(game, 'house', 4, 5).ok);
  assert.ok(placeBuilding(game, 'distillery', 6, 5, true).ok); // gedreht: 3 breit, 2 hoch
  return game;
}

test('Kopieren übernimmt alle berührten Gebäude mit ihrer Lage', () => {
  const plan = copyArea(gameWithGroup(), { x: 5, y: 4 }, { x: 4, y: 5 });
  assert.deepEqual(plan, {
    w: 2,
    h: 3,
    items: [
      { type: 'road', dx: 0, dy: 0, rotated: false },
      { type: 'road', dx: 1, dy: 0, rotated: false },
      { type: 'house', dx: 0, dy: 1, rotated: false },
    ],
  });
  assert.equal(copyArea(gameWithGroup(), { x: 12, y: 3 }, { x: 13, y: 3 }), null);
});

test('Drehen: viermal gedreht ergibt wieder denselben Bauplan', () => {
  const plan = copyArea(gameWithGroup(), { x: 4, y: 4 }, { x: 8, y: 6 });
  assert.equal(plan.w, 5);
  const once = rotateBlueprint(data, plan);
  assert.deepEqual([once.w, once.h], [plan.h, plan.w]);
  const distillery = once.items.find((i) => i.type === 'distillery');
  assert.deepEqual(distillery, { type: 'distillery', dx: 0, dy: 2, rotated: false });
  let back = plan;
  for (let i = 0; i < 4; i++) back = rotateBlueprint(data, back);
  assert.deepEqual(back, plan);
});

test('Bauplan an neuer Stelle bauen; jedes Gebäude kostet normal', () => {
  const game = gameWithGroup();
  const plan = copyArea(game, { x: 4, y: 4 }, { x: 8, y: 6 });
  const before = { coins: game.coins, wood: game.stock.test.wood };
  assert.ok(checkBlueprint(game, plan, 11, 3).every((p) => p.ok));
  assert.deepEqual(placeBlueprint(game, plan, 11, 3), { placed: 6, failed: 0, reason: undefined });
  assert.equal(game.coins, before.coins - 150);
  assert.equal(game.stock.test.wood, before.wood - 2 - 5);
  const blocked = placeBlueprint(game, plan, 11, 3);
  assert.equal(blocked.placed, 0);
  assert.equal(blocked.reason, 'Platz ist belegt');
});

test('Vorschau rechnet das Material für alle Gebäude zusammen; der Hafen wird nicht kopiert', () => {
  const game = gameWithGroup();
  const plan = copyArea(game, { x: 2, y: 2 }, { x: 8, y: 6 });
  assert.ok(!plan.items.some((i) => i.type === 'harbor'));
  assert.deepEqual(blueprintCost(data, plan), { wood: 7, coins: 150 });
  game.stock.test.wood = 5; // reicht für das Haus (2), nicht mehr für die Brennerei (5)
  const parts = checkBlueprint(game, plan, 11, 3);
  assert.equal(parts.filter((p) => !p.ok).length, 1);
  assert.equal(parts.find((p) => !p.ok).reason, 'Material reicht nicht für alle Gebäude');
});
