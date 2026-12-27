import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { addTransport, passableFor } from '../src/core/transport.js';
import { spawnPirate, updatePirates } from '../src/core/pirates.js';
import { chasePirate, hullOf, shotsLeft, updateCombat } from '../src/core/combat.js';
import { setDifficulty } from '../src/core/events.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';
import { makeArchipelago } from './testMap.js';

// Kleine Testwelt: Piraten erscheinen nahe (statt 30–50 Kacheln entfernt).
const data = loadData();
data.rules = { ...data.rules, pirates: { ...data.rules.pirates, spawnDistance: [3, 6] } };

// Schiffe weit genug vom Hafen (2,2), damit sie nicht als «im Hafen» gelten.
function seaGame() {
  const game = startGame(makeArchipelago(), data);
  const merchant = addTransport(game, 'merchant_ship', 16, 0);
  return { game, merchant };
}

function pirateAt(game, x, y) {
  const type = data.transportById.pirate_ship;
  const pirate = { id: game.nextId++, type: type.id, name: type.name, x, y, path: [], cargo: { tools: 5 }, hull: type.hull, reload: 0, spawnedAt: game.time, targetId: null, retargetAt: 1e9, seen: false };
  game.pirates.push(pirate);
  return pirate;
}

const fight = (game, seconds) => {
  const reports = [];
  for (let t = 0; t < seconds; t += 0.5) {
    game.time += 0.5;
    reports.push(...updateCombat(game, 0.5));
  }
  return reports;
};

test('Piraten erscheinen erst, wenn Kanonen baubar sind, und nicht auf «Friedlich»', () => {
  const { game } = seaGame();
  setDifficulty(game, 'normal');
  game.time = 10000;
  game.era = 'early_modern';
  game.unlocked = game.unlocked.filter((id) => id !== data.rules.pirates.fromBuilding);
  updatePirates(game, 0.5);
  assert.equal(game.pirates.length, 0, 'ohne Kanonengiesserei: keine Piraten');
  game.unlocked.push(data.rules.pirates.fromBuilding);
  updatePirates(game, 0.5);
  assert.equal(game.nextPirateAt.home, game.time + data.rules.pirates.firstDelay);
  game.time = game.nextPirateAt.home;
  updatePirates(game, 0.5);
  assert.equal(game.pirates.length, 1);
  setDifficulty(game, 'peaceful');
  game.pirates = [];
  game.time += 100000;
  updatePirates(game, 0.5);
  assert.equal(game.pirates.length, 0);
});

test('Ein Piratenschiff entsteht auf dem Meer und jagt das nächste Schiff', () => {
  const { game, merchant } = seaGame();
  const pirate = spawnPirate(game);
  assert.ok(pirate);
  assert.equal(game.tileAt(Math.floor(pirate.x), Math.floor(pirate.y)).terrain, 'sea');
  updatePirates(game, 0.5);
  assert.equal(pirate.targetId, merchant.id);
  assert.ok(pirate.path.length > 0 || Math.hypot(pirate.x - merchant.x, pirate.y - merchant.y) < 1.5);
});

test('Piraten versenken ein Handelsschiff; die Ladung treibt und ein anderes Schiff nimmt sie auf', () => {
  const { game, merchant } = seaGame();
  merchant.cargo = { wood: 30 };
  pirateAt(game, 19.5, 0.5);
  const reports = fight(game, 120);
  assert.ok(reports.some((r) => r.kind === 'attacked' && r.transport === merchant));
  assert.ok(reports.some((r) => r.kind === 'sunk' && r.transport === merchant));
  assert.ok(!game.transports.includes(merchant));
  assert.equal(game.flotsam.length, 1);
  assert.deepEqual(game.flotsam[0].goods, { wood: 30 });
  game.pirates = [];
  const rescuer = addTransport(game, 'small_merchant', Math.floor(game.flotsam[0].x), Math.floor(game.flotsam[0].y));
  const picked = fight(game, 0.5);
  assert.equal(rescuer.cargo.wood, 30);
  assert.equal(game.flotsam.length, 0);
  assert.ok(picked.some((r) => r.kind === 'collected'));
});

test('Ein versenktes Schiff fällt aus seiner Handelsroute', () => {
  const { game, merchant } = seaGame();
  const route = { id: 7, name: 'Holz', stops: [], active: true, problem: null };
  game.routes.push(route);
  merchant.routeId = route.id;
  pirateAt(game, 19.5, 0.5);
  const reports = fight(game, 120);
  const sunk = reports.find((r) => r.kind === 'sunk' && r.transport === merchant);
  assert.equal(sunk.route, route);
  assert.equal(merchant.routeId, null);
  assert.ok(!game.transports.some((t) => t.routeId === route.id));
});

test('Ein Pirat verfolgt ein entdecktes Schiff auch ausserhalb seines Jagdradius', () => {
  const { game, merchant } = seaGame();
  const rules = data.rules;
  data.rules = { ...rules, pirates: { ...rules.pirates, hunt: 3 } }; // kleiner Jagdradius für die kleine Testwelt
  try {
    const pirate = pirateAt(game, 17.5, 0.5);
    pirate.retargetAt = 0;
    updatePirates(game, 0.1);
    assert.equal(pirate.targetId, merchant.id);
    merchant.x = 30.5; // weit weg, aber noch auf See
    pirate.retargetAt = 0;
    updatePirates(game, 0.1);
    assert.equal(pirate.targetId, merchant.id, 'bleibt am Ziel');
    const other = pirateAt(game, 17.5, 0.5);
    other.retargetAt = 0;
    updatePirates(game, 0.1);
    assert.equal(other.targetId, null, 'ein neuer Pirat sieht das Schiff nicht');
  } finally {
    data.rules = rules;
  }
});

test('Treibgut vergeht nach der Zeit aus den Regeln', () => {
  const { game } = seaGame();
  game.flotsam.push({ id: 99, x: 30.5, y: 0.5, goods: { wood: 5 }, until: game.time + 10 });
  game.transports = game.transports.filter((t) => t.type === 'boat');
  fight(game, 11);
  assert.equal(game.flotsam.length, 0);
});

test('Ein Kriegsschiff versenkt Piraten; deren Beute treibt im Meer', () => {
  const { game, merchant } = seaGame();
  game.transports.splice(game.transports.indexOf(merchant), 1);
  const warship = addTransport(game, 'warship', 16, 0);
  warship.cargo.gunpowder = 6;
  pirateAt(game, 18.5, 0.5);
  const reports = fight(game, 120);
  assert.ok(reports.some((r) => r.kind === 'pirateSunk'));
  assert.equal(game.pirates.length, 0);
  assert.ok(game.transports.includes(warship), 'Kriegsschiff überlebt');
  assert.ok(hullOf(game, warship) < data.transportById.warship.hull);
  assert.ok(game.flotsam.some((f) => f.goods.tools === 5));
});

test('Kriegsschiff verfolgt ein Piratenschiff auf Befehl; ein Handelsschiff kann das nicht', () => {
  const { game, merchant } = seaGame();
  const warship = addTransport(game, 'warship', 30, 0);
  const pirate = pirateAt(game, 16.5, 0.5);
  assert.equal(chasePirate(game, merchant, pirate).ok, false);
  assert.ok(chasePirate(game, warship, pirate).ok);
  assert.equal(warship.chaseId, pirate.id);
  assert.ok(warship.path.length > 0);
});

test('Im Hafen sind Schiffe geschützt, repariert werden sie nur an der Werft', () => {
  const game = startGame(makeArchipelago(), data);
  const boat = game.transports[0]; // liegt am Hafen
  boat.hull = 10;
  pirateAt(game, boat.x + 1, boat.y);
  fight(game, 10);
  assert.ok(game.transports.includes(boat), 'nicht beschossen');
  assert.equal(hullOf(game, boat), 10, 'im Hafen keine Reparatur');
  game.pirates = [];
  game.unlocked.push('shipyard');
  Object.assign(game.stock.test, { wood: 50, boards: 40 });
  assert.ok(placeBuilding(game, 'shipyard', 4, 2).ok);
  fight(game, 10);
  assert.ok(hullOf(game, boat) > 10, 'an der Werft repariert');
});

test('Piraten, Treibgut und Rumpf werden gespeichert', () => {
  const { game, merchant } = seaGame();
  merchant.hull = 33;
  pirateAt(game, 25.5, 0.5);
  game.flotsam.push({ id: 98, x: 30.5, y: 0.5, goods: { wood: 5 }, until: 500 });
  game.nextPirateAt = { home: 1234 };
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.equal(loaded.pirates.length, 1);
  assert.deepEqual(loaded.flotsam, game.flotsam);
  assert.deepEqual(loaded.nextPirateAt, { home: 1234 });
  assert.equal(hullOf(loaded, loaded.transports.find((t) => t.id === merchant.id)), 33);
});

test('Kriegsschiff verschiesst Schwarzpulver; ohne Munition schweigen die Kanonen', () => {
  const { game, merchant } = seaGame();
  game.transports.splice(game.transports.indexOf(merchant), 1);
  const warship = addTransport(game, 'warship', 16, 0);
  const pirate = pirateAt(game, 18.5, 0.5);
  const full = pirate.hull;
  fight(game, 30);
  assert.equal(pirate.hull, full, 'ohne Schwarzpulver kein Schuss');
  warship.cargo.gunpowder = 1;
  const ammo = data.transportById.warship.weapon.ammo;
  assert.equal(shotsLeft(game, warship), ammo.shotsPerUnit);
  fight(game, 60);
  assert.ok(pirate.hull < full, 'mit Schwarzpulver wird geschossen');
  assert.equal(warship.cargo.gunpowder || 0, 0, 'Pulver verbraucht');
  assert.ok(shotsLeft(game, warship) < ammo.shotsPerUnit);
});

test('Hafen und Küstenkanone schiessen mit Schwarzpulver aus dem Inselvorrat auf Piraten', () => {
  const game = startGame(makeArchipelago(), data);
  const pirate = pirateAt(game, 6.5, 0.5); // rund 4 Kacheln vom Hafen (Mitte 3,3)
  const full = pirate.hull;
  game.stock.test.gunpowder = 0;
  fight(game, 10);
  assert.equal(pirate.hull, full, 'ohne Pulver schweigt der Hafen');
  game.stock.test.gunpowder = 2;
  const reports = fight(game, 10);
  assert.ok(pirate.hull < full, 'der Hafen trifft');
  assert.ok(game.stock.test.gunpowder < 2, 'Pulver aus dem Vorrat');
  assert.ok(reports.some((r) => r.kind === 'coastFire'));
  assert.equal(pirate.lastHitByPlayer, true);
  // Küstenkanone: höchstens 3 Felder vom Meer, Reichweite grösser als die des Hafens
  game.unlocked.push('coast_cannon');
  Object.assign(game.stock.test, { boards: 20, cannons: 2, gunpowder: 10 });
  game.coins = 5000;
  assert.match(placeBuilding(game, 'coast_cannon', 10, 6).reason, /höchstens 3 Felder vom Meer/);
  placeBuilding(game, 'road', 4, 3);
  const cannon = placeBuilding(game, 'coast_cannon', 5, 3).building;
  assert.ok(cannon);
  assert.ok(data.buildingById.coast_cannon.weapon.range > data.buildingById.harbor.weapon.range);
  const far = pirateAt(game, 10, 1); // ausser Reichweite des Hafens (Mitte 3,3), in Reichweite der Kanone (5,5;3,5)
  game.pirates = [far];
  const before = far.hull;
  simulate(game, 0);
  fight(game, 6);
  assert.ok(far.hull < before, 'Kanone trifft weiter draussen');
});

test('Geschützbatterie steht im Meer, ohne Weg, und versperrt Schiffen den Weg', () => {
  const game = startGame(makeArchipelago(), data);
  game.transports = [];
  game.unlocked.push('coast_battery');
  Object.assign(game.stock.test, { boards: 20, steel: 10, cannons: 4, gunpowder: 10 });
  game.coins = 5000;
  assert.match(placeBuilding(game, 'coast_battery', 10, 5).reason, /nicht auf/, 'nicht an Land');
  assert.match(placeBuilding(game, 'coast_battery', 2, 0).reason, /Zu nahe an Hafen/, 'nicht vor dem Hafen');
  const battery = placeBuilding(game, 'coast_battery', 18, 5).building;
  assert.ok(battery, 'im Meer neben der Küste');
  assert.equal(battery.connected, true, 'verbunden ohne Weg, weil die Insel einen Hafen hat');
  assert.equal(battery.site, undefined, 'sofort fertig');
  assert.equal(passableFor(game, 'ship')(18, 5), false, 'Schiffe fahren aussen herum');
  const pirate = pirateAt(game, 19.5, 9.5);
  game.pirates = [pirate];
  fight(game, 6);
  assert.ok(pirate.hull < data.transportById.pirate_ship.hull, 'die Batterie trifft');
});

test('Geschütze schiessen zuerst auf den Piraten, der ein Schiff jagt', () => {
  const game = startGame(makeArchipelago(), data);
  game.stock.test.gunpowder = 10;
  const idle = pirateAt(game, 4, 0.5); // näher am Hafen
  const hunter = pirateAt(game, 6.5, 0.5);
  hunter.targetId = 999;
  fight(game, 4);
  assert.equal(idle.hull, data.transportById.pirate_ship.hull, 'der ruhige bleibt verschont');
  assert.ok(hunter.hull < data.transportById.pirate_ship.hull);
});
