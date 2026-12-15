import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { isExplored, isVisible } from '../src/core/fog.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';

const data = loadData();

test('zu Beginn ist nur die Umgebung des Startboots erkundet; die Startinsel ist ganz sichtbar', () => {
  const game = createGame('nebel', data);
  const boat = game.transports[0];
  const home = game.world.territories.find((t) => t.home);
  assert.ok(isExplored(game, boat.x, boat.y));
  assert.equal(isExplored(game, 0, 0), false);
  assert.ok(isVisible(game, home.x, home.y), 'ganze Startinsel, auch die entfernte Ecke');
  assert.ok(isExplored(game, home.x, home.y), 'Nebelfelder über der Startinsel sind erkundet');
  assert.equal(isVisible(game, 0, 0), false);
});

test('ein fahrendes Schiff lichtet den Nebel; eine Insel ist erst sichtbar, wenn sie entdeckt ist', () => {
  const game = createGame('nebel', data);
  const boat = game.transports[0];
  const ore = game.world.territories.find((t) => t.id === 'ore');
  const [x, y] = [ore.x + ore.width + 15, ore.y + ore.height / 2]; // 15 Kacheln östlich der Erzinsel
  Object.assign(boat, { x, y, path: [] });
  simulate(game, 0.25);
  assert.ok(isExplored(game, x, y));
  assert.equal(isVisible(game, ore.x + ore.width - 1, y), false, 'Erzinsel noch nicht entdeckt');
  Object.assign(boat, { x: ore.x + ore.width + 5 });
  simulate(game, 0.25);
  assert.ok(game.discovered.includes('ore'));
  assert.ok(isVisible(game, ore.x, ore.y) && isExplored(game, ore.x, ore.y), 'jetzt die ganze Insel');
});

test('der erkundete Bereich wird gespeichert', () => {
  const game = createGame('nebel', data);
  Object.assign(game.transports[0], { x: 20, y: 340, path: [] });
  simulate(game, 0.25);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data);
  assert.deepEqual(loaded.fog.explored, game.fog.explored);
  assert.ok(isExplored(loaded, 20, 340));
});
