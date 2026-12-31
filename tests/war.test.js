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
import { buildingTarget, hitBuilding, hitPointsOf } from '../src/core/siege.js';
import { dockedAt } from '../src/core/trade.js';
import { productionFactor } from '../src/core/events.js';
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

// Krieg Schritt 2: Gebäude beschiessen (src/core/siege.js).
test('Im Krieg beschiesst ein Kriegsschiff den Hafen des Konkurrenten: beschädigt kein Handel, danach Reparatur von selbst', () => {
  const game = createGame('siege', data);
  const rival = game.rivals[0];
  const home = islandsOf(rival)[0];
  const harbor = rival.buildings.find((b) => data.buildingById[b.type].harbor);
  rival.transports.length = 0; // keine Schiffe, die zuerst beschossen würden
  rival.stock[home.id].gunpowder = 0; // Hafenkanone schweigt
  const spot = seaNear(game, rival);
  const warship = addTransport(game, 'warship', spot.x, spot.y);
  warship.cargo = { gunpowder: 20, coal: 10 };
  simulate(game, 10);
  assert.equal(harbor.damage, undefined, 'im Frieden kein Beschuss');
  declareWar(game, rival);
  simulate(game, 4);
  assert.ok(harbor.damage > 0, 'Hafen getroffen');
  assert.ok(!harbor.wrecked);
  harbor.damage = hitPointsOf(game, harbor) - 1;
  for (let t = 0; t < 10 && !harbor.wrecked; t++) simulate(game, 1);
  assert.ok(harbor.wrecked, 'beschädigt');
  assert.ok(rivalMarket(game, rival, home), 'Markt besteht');
  // Beschädigter Hafen ist kein Markt mehr, Betriebe und Häuser stehen still.
  game.transports.splice(game.transports.indexOf(warship), 1);
  const merchant = addTransport(game, 'small_merchant', spot.x, spot.y);
  assert.equal(dockedAt(game, merchant)?.rival, undefined, 'am beschädigten Hafen kein Handel');
  assert.equal(productionFactor(game, harbor), 0);
  // Reparatur: erst nach `repairDelay` ohne Treffer, dann `repairPerSecond`.
  const s = w.siege;
  simulate(game, s.repairDelay - 2);
  assert.ok(harbor.wrecked);
  for (let t = 0; t < hitPointsOf(game, harbor) / s.repairPerSecond + 10 && harbor.wrecked; t++) simulate(game, 1);
  assert.ok(!harbor.wrecked && !harbor.damage, 'repariert');
  assert.ok(dockedAt(game, merchant)?.rival, 'wieder ein Markt');
});

test('Ziele: zuerst Geschütze, dann Hafen; beschädigtes Geschütz schweigt; Spielstand behält den Schaden', () => {
  const game = createGame('siege', data);
  const rival = game.rivals[0];
  declareWar(game, rival);
  const harbor = rival.buildings.find((b) => data.buildingById[b.type].harbor);
  const ship = { x: harbor.x + 0.5, y: harbor.y + 0.5 };
  assert.equal(buildingTarget(game, game, ship, 4).b, harbor);
  const gun = { id: game.nextId++, type: 'coast_cannon', x: harbor.x + 2, y: harbor.y, w: 1, h: 1, territoryId: harbor.territoryId, connected: true };
  rival.buildings.push(gun);
  assert.equal(buildingTarget(game, game, ship, 4).b, gun, 'Geschütz zuerst');
  assert.equal(buildingTarget(game, rival, ship, 4), null, 'eigene Gebäude nicht');
  const news = hitBuilding(game, rival, gun, 999);
  assert.equal(news.kind, 'rivalBuildingWrecked');
  assert.equal(buildingTarget(game, game, ship, 4).b, harbor, 'beschädigte nicht mehr');
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  const again = loaded.rivals.find((r) => r.id === rival.id).buildings.find((b) => b.id === gun.id);
  assert.ok(again.wrecked);
  assert.equal(again.damage, hitPointsOf(game, gun));
});

test('Im Krieg fährt ein Kriegsschiff des Konkurrenten zur Insel des Spielers und beschiesst den Hafen', () => {
  const game = createGame('siege', data);
  const rival = game.rivals[0];
  const home = islandsOf(rival)[0];
  const range = w.siege.raidRange;
  w.siege.raidRange = 10000; // Startinseln liegen weit auseinander
  try {
    const spot = seaNear(game, rival);
    rival.transports.push({ id: game.nextId++, type: 'warship', name: 'Wache', x: spot.x + 0.5, y: spot.y + 0.5, path: [], cargo: { gunpowder: 6, coal: 10 }, guard: { home: home.id, targetId: null, at: 0 } });
    const harbor = game.buildings.find((b) => data.buildingById[b.type].harbor);
    game.stock[harbor.territoryId].gunpowder = 0;
    let hit = false;
    for (let t = 0; t < 900 && !hit; t += 5) {
      simulate(game, 5);
      hit = harbor.damage > 0 || !!harbor.wrecked;
    }
    assert.equal(hit, false, 'im Frieden kein Überfall');
    declareWar(game, rival);
    for (let t = 0; t < 900 && !hit; t += 5) {
      simulate(game, 5);
      hit = harbor.damage > 0 || !!harbor.wrecked;
    }
    assert.ok(hit, 'Hafen des Spielers beschossen');
  } finally {
    w.siege.raidRange = range;
  }
});
