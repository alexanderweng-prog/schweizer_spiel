import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { addTransport, isMoving, sendTransport } from '../src/core/transport.js';
import { addPatrolPoint, fuelSeconds, needsSupply, sendToShipyard, setAutoSupply, setEscort } from '../src/core/fleet.js';
import { dockedAt, loadGood, usedSpace } from '../src/core/trade.js';
import { loadData } from './helpers.js';
import { makeArchipelago } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};

test('Kriegsschiff braucht Kohle; im eigenen Hafen tankt es aus dem Inselvorrat bis zum Tank', () => {
  const game = startGame(makeArchipelago(), data);
  const type = data.transportById.warship;
  assert.ok(type.fuel, 'Kriegsschiff hat Brennstoffbedarf');
  const harborBoat = game.transports[0];
  const warship = addTransport(game, 'warship', Math.floor(harborBoat.x), Math.floor(harborBoat.y));
  assert.ok(dockedAt(game, warship)?.building, 'liegt am Hafen');
  game.stock.test.coal = 50;
  run(game, 1);
  assert.equal(warship.cargo.coal, type.fuel.tank);
  assert.equal(game.stock.test.coal, 50 - type.fuel.tank);
  assert.equal(fuelSeconds(game, warship), type.fuel.tank * type.fuel.secondsPerUnit);
});

test('Mindestbestand gilt auch beim Auftanken', () => {
  const game = startGame(makeArchipelago(), data);
  const boat = game.transports[0];
  game.reserves.test = { coal: 46 };
  game.stock.test.coal = 50;
  const warship = addTransport(game, 'warship', Math.floor(boat.x), Math.floor(boat.y));
  run(game, 1);
  assert.equal(warship.cargo.coal, 4);
});

test('Begleitschutz: das Kriegsschiff folgt dem begleiteten Schiff', () => {
  const game = startGame(makeArchipelago(), data);
  const merchant = addTransport(game, 'merchant_ship', 10, 0);
  const warship = addTransport(game, 'warship', 16, 0);
  warship.cargo.coal = 10;
  assert.equal(setEscort(game, merchant, warship).ok, false, 'Handelsschiff kann nicht begleiten');
  assert.ok(setEscort(game, warship, merchant).ok);
  merchant.path = [];
  run(game, 4);
  assert.ok(Math.hypot(warship.x - merchant.x, warship.y - merchant.y) <= data.rules.supply.escortDistance + 0.5);
  // Begleitetes Schiff weg: Befehl erlischt
  game.transports.splice(game.transports.indexOf(merchant), 1);
  run(game, 2);
  assert.equal(warship.escortId, null);
});

test('Patrouille: das Kriegsschiff fährt die Punkte immer wieder ab', () => {
  const game = startGame(makeArchipelago(), data);
  const warship = addTransport(game, 'warship', 12, 0);
  warship.cargo.coal = 10;
  const result = addPatrolPoint(game, warship, { x: 20, y: 0 });
  assert.ok(result.ok);
  assert.equal(result.count, 2);
  const seen = new Set();
  for (let t = 0; t < 30; t += 0.5) {
    simulate(game, 0.5);
    seen.add(Math.floor(warship.x));
  }
  assert.ok(seen.has(20) && seen.has(12), 'beide Enden erreicht');
});

test('Patrouille: ein Kriegsschiff greift ein erkanntes Piratenschiff an und patrouilliert danach weiter', () => {
  const game = startGame(makeArchipelago(), data);
  const warship = addTransport(game, 'warship', 12, 0);
  warship.cargo.coal = 10;
  addPatrolPoint(game, warship, { x: 20, y: 0 });
  const type = data.transportById.pirate_ship;
  const pirate = { id: game.nextId++, type: type.id, name: type.name, x: 30.5, y: 0.5, path: [], cargo: {}, hull: type.hull, reload: 0, spawnedAt: game.time, targetId: null, retargetAt: 1e9, seen: false };
  game.pirates.push(pirate);
  assert.ok(Math.hypot(pirate.x - warship.x, pirate.y - warship.y) > data.transportById.warship.sight, 'noch ausser Sicht');
  const reports = [];
  for (let t = 0; t < 40 && warship.chaseId == null; t += 0.5) reports.push(...simulate(game, 0.5).naval);
  assert.equal(warship.chaseId, pirate.id, 'greift an, sobald der Pirat in Sicht ist');
  assert.ok(reports.some((r) => r.kind === 'engaging' && r.pirate === pirate));
  assert.ok(warship.patrol, 'Patrouille bleibt gespeichert');
  game.pirates = []; // Pirat versenkt oder abgezogen
  run(game, 3);
  assert.equal(warship.chaseId, null);
  assert.ok(isMoving(warship), 'fährt wieder Patrouille');
});

test('Ohne Patrouille greift ein Kriegsschiff nicht von selbst an', () => {
  const game = startGame(makeArchipelago(), data);
  const warship = addTransport(game, 'warship', 12, 0);
  const type = data.transportById.pirate_ship;
  game.pirates.push({ id: game.nextId++, type: type.id, name: type.name, x: 14.5, y: 0.5, path: [], cargo: {}, hull: type.hull, reload: 0, spawnedAt: game.time, targetId: null, retargetAt: 1e9, seen: false });
  run(game, 2);
  assert.equal(warship.chaseId ?? null, null);
});

test('Selbstversorgung: beschädigt fährt das Schiff zur Werft, wird repariert und fährt weiter', () => {
  const game = startGame(makeArchipelago(), data);
  game.unlocked.push('shipyard');
  Object.assign(game.stock.test, { wood: 50, boards: 40 });
  assert.ok(placeBuilding(game, 'shipyard', 4, 2).ok);
  const warship = addTransport(game, 'warship', 20, 0);
  warship.cargo.coal = 10;
  warship.hull = 30;
  addPatrolPoint(game, warship, { x: 28, y: 0 });
  assert.ok(needsSupply(game, warship));
  run(game, 2);
  assert.ok(!warship.supplying, 'ohne Schalter keine Rückkehr');
  setAutoSupply(warship, true);
  run(game, 2);
  assert.equal(warship.supplying, 'repair');
  run(game, 120);
  assert.equal(warship.supplying, false, 'versorgt');
  assert.equal(warship.hull, undefined, 'ganz repariert');
  assert.ok(warship.patrol, 'Patrouille bleibt');
  run(game, 10);
  assert.ok(isMoving(warship), 'fährt wieder Patrouille');
});

test('Selbstversorgung bei Kohlemangel: tankt im Hafen nach', () => {
  const game = startGame(makeArchipelago(), data);
  game.stock.test.coal = 30;
  const warship = addTransport(game, 'warship', 20, 0);
  setAutoSupply(warship, true);
  run(game, 90);
  assert.equal(warship.cargo.coal, data.transportById.warship.fuel.tank);
  assert.equal(warship.supplying, false);
});

test('Selbstversorgung fährt zum nächsten Hafen, der das Material hat (Mindestbestand zählt)', () => {
  const game = startGame(makeArchipelago(), data);
  const boat = game.transports[0];
  const start = { x: Math.floor(boat.x), y: Math.floor(boat.y) };
  loadGood(game, boat, 'wood', 10);
  sendTransport(game, boat, 27, 0);
  run(game, 60);
  assert.ok(placeBuilding(game, 'harbor', 26, 3).ok, 'zweiter Hafen');
  game.stock.test.coal = 20;
  game.reserves.test = { coal: 20 }; // im Hafen der Startinsel nichts ladbar
  game.stock.zweite.coal = 30;
  const warship = addTransport(game, 'warship', start.x, start.y);
  assert.ok(dockedAt(game, warship)?.building, 'liegt am Hafen ohne ladbare Kohle');
  setAutoSupply(warship, true);
  run(game, 1);
  assert.equal(warship.supplying, 'fuel', 'fährt los statt zu warten');
  run(game, 90);
  assert.equal(dockedAt(game, warship)?.territory.id, 'zweite');
  assert.equal(warship.cargo.coal, data.transportById.warship.fuel.tank);
  assert.equal(game.stock.test.coal, 20, 'Startinsel unangetastet');
});

test('Ohne Werft keine Reparatur: Selbstversorgung fährt dann nur zum Tanken', () => {
  const game = startGame(makeArchipelago(), data);
  game.stock.test.coal = 30;
  const warship = addTransport(game, 'warship', 20, 0);
  warship.hull = 30;
  setAutoSupply(warship, true);
  run(game, 2);
  assert.equal(warship.supplying, 'fuel');
  run(game, 90);
  assert.equal(warship.cargo.coal, data.transportById.warship.fuel.tank);
  assert.equal(warship.hull, 30, 'nicht repariert');
  assert.equal(warship.supplying, false);
});

test('Von Hand zur Werft: Schiff fährt hin, wird repariert und bleibt dort', () => {
  const game = startGame(makeArchipelago(), data);
  const ship = addTransport(game, 'merchant_ship', 20, 0);
  ship.hull = 20;
  assert.match(sendToShipyard(game, ship).reason, /Keine fertige/);
  game.unlocked.push('shipyard');
  Object.assign(game.stock.test, { wood: 50, boards: 40 });
  assert.ok(placeBuilding(game, 'shipyard', 4, 2).ok);
  ship.routeId = 7;
  assert.ok(sendToShipyard(game, ship).ok);
  assert.equal(ship.routeId, null, 'Route aufgehoben');
  run(game, 120);
  assert.equal(ship.hull, undefined, 'ganz repariert');
  assert.ok(!isMoving(ship), 'bleibt an der Werft');
  assert.match(sendToShipyard(game, ship).reason, /schon an einer Werft/);
});

test('Kriegsschiff lädt im eigenen Hafen Schwarzpulver bis zum Tank nach', () => {
  const game = startGame(makeArchipelago(), data);
  const ammo = data.transportById.warship.weapon.ammo;
  const harborBoat = game.transports[0];
  const warship = addTransport(game, 'warship', Math.floor(harborBoat.x), Math.floor(harborBoat.y));
  assert.ok(needsSupply(game, warship), 'ohne Pulver muss es nachladen');
  Object.assign(game.stock.test, { coal: 50, gunpowder: 20 });
  run(game, 1);
  assert.equal(warship.cargo.gunpowder, ammo.tank);
  assert.equal(game.stock.test.gunpowder, 20 - ammo.tank);
  assert.ok(!needsSupply(game, warship));
});

test('Kohle und Schwarzpulver im Tank belegen keinen Laderaum', () => {
  const game = startGame(makeArchipelago(), data);
  const type = data.transportById.warship;
  const harborBoat = game.transports[0];
  const warship = addTransport(game, 'warship', Math.floor(harborBoat.x), Math.floor(harborBoat.y));
  Object.assign(game.stock.test, { coal: 50, gunpowder: 20, wood: 100 });
  warship.cargo.wood = type.capacity;
  assert.equal(usedSpace(game, warship), type.capacity, 'Laderaum voll');
  run(game, 1);
  assert.equal(warship.cargo.coal, type.fuel.tank, 'tankt trotz vollem Laderaum');
  assert.equal(warship.cargo.gunpowder, type.weapon.ammo.tank);
  assert.equal(usedSpace(game, warship), type.capacity, 'Tank zählt nicht zur Ladung');
  assert.equal(loadGood(game, warship, 'coal', 5).moved, 0, 'mehr Kohle als der Tank ist Ladung');
});
