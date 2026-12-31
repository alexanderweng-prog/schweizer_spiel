import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { islandsOf, rivalMarket } from '../src/core/rivals.js';
import { isHostile, signTreaty, treatyOf } from '../src/core/treaty.js';
import { addTransport } from '../src/core/transport.js';
import { nearestPassable } from '../src/core/pathfinding.js';
import { passableFor } from '../src/core/transport.js';
import { atWar, declareWar, enemiesOfRival, enemyShips, makePeace, peaceStatus, updateWar, warStatus } from '../src/core/war.js';
import { chasePirate } from '../src/core/combat.js';
import { loadData } from './helpers.js';

const data = loadData({ rivals: true });
const w = data.rivals.war;

// Wasserkachel vor dem Hafen des Konkurrenten.
const seaNear = (game, rival) => {
  const harbor = rival.buildings.find((b) => data.buildingById[b.type].harbor);
  return nearestPassable(passableFor(game, 'ship'), harbor.x + 1, harbor.y + 1, 14);
};

test('Krieg erklären: Verträge enden, Ansehen sinkt, kein Handel; Frieden erst nach der Mindestdauer und gegen Münzen', () => {
  const game = createGame('war', data);
  const rival = game.rivals[0];
  game.coins = 10000;
  rival.reputation = 70;
  assert.ok(signTreaty(game, rival, 'trade').ok);
  assert.ok(warStatus(game, rival).ok);
  assert.ok(declareWar(game, rival).ok);
  assert.ok(atWar(rival));
  assert.equal(treatyOf(rival), null, 'Vertrag beendet');
  assert.equal(rival.reputation, 70 - w.declarePenalty);
  assert.ok(isHostile(game, rival), 'im Krieg feindlich');
  assert.ok(rivalMarket(game, rival, islandsOf(rival)[0]).closed, 'kein Handel');
  assert.equal(warStatus(game, rival).ok, false, 'nicht zweimal');
  assert.equal(peaceStatus(game, rival).ok, false, 'Frieden nicht sofort');
  game.time += w.minDuration;
  game.coins = w.peaceCost - 1;
  assert.equal(makePeace(game, rival).ok, false, 'zu wenig Münzen');
  game.coins = w.peaceCost + 100;
  const rivalCoins = rival.coins;
  assert.ok(makePeace(game, rival).ok);
  assert.equal(game.coins, 100);
  assert.equal(rival.coins, rivalCoins + w.peaceCost);
  assert.ok(!atWar(rival));
  assert.ok(rival.reputation >= w.peaceReputation);
  assert.equal(warStatus(game, rival).ok, false, 'Waffenruhe');
  game.time += w.truce;
  assert.ok(warStatus(game, rival).ok, 'nach der Waffenruhe wieder möglich');
});

test('Hält die Feindschaft an, erklärt der Konkurrent den Krieg (nicht während der Waffenruhe)', () => {
  const game = createGame('war', data);
  const rival = game.rivals[0];
  rival.reputation = 5;
  assert.deepEqual(updateWar(game, rival, true), [], 'noch nicht');
  game.time += w.declareAfter - 1;
  assert.deepEqual(updateWar(game, rival, true), []);
  game.time += 1;
  const news = updateWar(game, rival, true);
  assert.equal(news[0]?.kind, 'warDeclared');
  assert.equal(rival.war.by, 'rival');
  // Waffenruhe: keine neue Erklärung
  const other = game.rivals[1];
  other.truceUntil = game.time + 1000;
  updateWar(game, other, true);
  game.time += w.declareAfter;
  assert.deepEqual(updateWar(game, other, true), []);
  // Ende der Feindschaft setzt die Zählung zurück
  const third = createGame('war2', data).rivals[0];
  updateWar(third.base, third, true);
  updateWar(third.base, third, false);
  assert.equal(third.ai.hostileSince, null);
});

test('Im Krieg beschiessen Kriegsschiffe des Spielers die Schiffe des Konkurrenten, im Frieden nicht', () => {
  const game = createGame('war', data);
  const rival = game.rivals[0];
  const [merchant] = rival.transports;
  const spot = seaNear(game, rival);
  merchant.x = spot.x + 0.5;
  merchant.y = spot.y + 0.5;
  merchant.path = [];
  const warship = addTransport(game, 'warship', spot.x, spot.y);
  warship.cargo = { gunpowder: 5, coal: 10 };
  assert.ok(!enemyShips(game).includes(merchant), 'im Frieden kein Gegner');
  for (let t = 0; t < 10; t++) simulate(game, 0.5);
  assert.equal(merchant.hull, undefined, 'im Frieden unbeschädigt');
  declareWar(game, rival);
  assert.ok(enemyShips(game).includes(merchant));
  assert.ok(enemiesOfRival(game, rival).includes(warship), 'Spielerschiffe sind Gegner des Konkurrenten');
  assert.ok(chasePirate(game, warship, merchant).ok, 'Rechtsklick-Verfolgung geht auch auf feindliche Schiffe');
  for (let t = 0; t < 10; t++) simulate(game, 0.5);
  assert.ok(!rival.transports.includes(merchant) || merchant.hull < data.transportById[merchant.type].hull, 'beschossen');
  // Die Hafenkanone des Konkurrenten schiesst im Krieg auf das Kriegsschiff (Pulver aus seinem Vorrat).
  rival.stock[islandsOf(rival)[0].id].gunpowder = 10;
  for (let t = 0; t < 20; t++) simulate(game, 0.5);
  assert.ok(warship.hull < data.transportById.warship.hull, 'Spielerschiff getroffen');
});

test('Krieg bleibt im Spielstand erhalten', () => {
  const game = createGame('war', data);
  const rival = game.rivals[0];
  declareWar(game, rival);
  rival.truceUntil = 123;
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  const again = loaded.rivals.find((r) => r.id === rival.id);
  assert.ok(atWar(again));
  assert.equal(again.war.by, 'player');
  assert.ok(!atWar(loaded.rivals.find((r) => r.id !== rival.id)));
});
