import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, createGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { allBuildings, buildingOwner, islandsOf, ownerOf } from '../src/core/rivals.js';
import { trySettle } from '../src/core/rivalAi.js';
import { loadData } from './helpers.js';

const data = loadData({ workers: true, logistics: true, economy: true, wellbeing: true, rivals: true });
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t++) simulate(game, 1);
};

// Ein Spiel, in dem die Konkurrenten 20 Minuten gewirtschaftet haben (einmal rechnen, mehrfach prüfen).
const played = (() => {
  const game = createGame('rivals', data);
  run(game, 1200);
  return game;
})();

test('Konkurrenten beginnen auf einer Zufallsinsel ihrer Karte, die ihnen gehört', () => {
  const game = createGame('rivals', data);
  assert.equal(game.rivals.length, data.rivals.list.length);
  for (const rival of game.rivals) {
    const [island] = islandsOf(rival);
    assert.ok(island.random, `${rival.name}: Startinsel ist eine Zufallsinsel`);
    assert.equal(island.map, rival.map);
    assert.equal(ownerOf(game, island), rival);
    assert.ok(rival.buildings.some((b) => data.buildingById[b.type].harbor));
    assert.equal(game.stock[island.id].wood, data.rivals.start.goods.wood);
  }
  const islands = game.rivals.map((r) => islandsOf(r)[0].id);
  assert.equal(new Set(islands).size, islands.length, 'jeder auf einer eigenen Insel');
});

test('der Spieler kann auf der Insel eines Konkurrenten nicht bauen', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [island] = islandsOf(rival);
  game.discovered.push(island.id);
  const check = canPlace(game, 'road', island.x + island.start.x, island.y + island.start.y);
  assert.equal(check.ok, false);
});

test('Konkurrenten wachsen nach denselben Regeln: Häuser, Betriebe, Bewohner, alles am Wegnetz', () => {
  for (const rival of played.rivals) {
    const houses = rival.buildings.filter((b) => b.tier && !b.site);
    const residents = rival.buildings.reduce((sum, b) => sum + (b.residents || 0), 0);
    assert.ok(houses.length >= 3, `${rival.name}: ${houses.length} Wohnhäuser`);
    assert.ok(residents > 40, `${rival.name}: ${residents} Bewohner`);
    assert.ok(rival.buildings.some((b) => data.buildingById[b.type].production?.outputs?.fish), `${rival.name}: Fischer`);
    const loose = rival.buildings.filter((b) => !b.site && !b.connected);
    assert.equal(loose.length, 0, `${rival.name}: alle Gebäude verbunden`);
    for (const b of rival.buildings) assert.equal(game_owner(b), rival);
  }
  // Spieler und Konkurrenten teilen sich keine Kachel.
  const tiles = new Set();
  for (const b of allBuildings(played)) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      assert.ok(!tiles.has(`${x},${y}`));
      tiles.add(`${x},${y}`);
    }
  }
});

function game_owner(b) {
  return buildingOwner(played, b);
}

test('Konkurrenten rechnen mit eigener Kasse und Forschung, nicht mit der des Spielers', () => {
  const game = createGame('rivals', data);
  const coins = game.coins;
  run(game, 300);
  for (const rival of game.rivals) {
    assert.notEqual(rival.coins, data.rivals.start.coins, `${rival.name}: Kasse bewegt sich`);
    assert.notEqual(rival.researched, game.researched);
  }
  // Der Spieler hat nichts gebaut: Seine Kasse ändert sich nur durch die Hafenleute und den Unterhalt.
  assert.ok(Math.abs(game.coins - coins) < 200);
  assert.equal(game.buildings.length, 1);
});

test('Besiedlung: Fahrt zu einer freien Insel, bei Ankunft gehört sie dem Konkurrenten', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [home] = islandsOf(rival);
  Object.assign(game.stock[home.id], { wood: 100, fish: 50 });
  rival.ai.crowded = true;
  rival.ai.nextSettle = 0;
  const target = trySettle(rival);
  assert.ok(target, 'Ziel gefunden');
  assert.ok(target.random, 'vor der Frühen Neuzeit des Spielers nur Zufallsinseln');
  assert.equal(target.owner, null, 'erst bei Ankunft in Besitz');
  run(game, 300);
  assert.equal(target.owner, rival.id);
  assert.ok(islandsOf(rival).includes(target));
});

test('Spielstand: Konkurrenten, ihre Gebäude und Inseln bleiben erhalten', () => {
  const save = JSON.parse(JSON.stringify(serialize(played)));
  const loaded = deserialize(save, data);
  assert.deepEqual(JSON.parse(JSON.stringify(serialize(loaded))), save);
  for (const [i, rival] of loaded.rivals.entries()) {
    assert.equal(rival.buildings.length, played.rivals[i].buildings.length);
    for (const island of islandsOf(rival)) assert.equal(island.owner, rival.id);
  }
  // Gleich weiterrechnen ergibt dasselbe.
  run(loaded, 60);
  run(played, 60);
  assert.equal(Math.round(loaded.rivals[0].coins), Math.round(played.rivals[0].coins));
});
