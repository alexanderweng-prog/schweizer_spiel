// Simulation im Web Worker: Abbild des Zustands, Befehle, Schleife (src/core/snapshot.js, src/core/commands.js, src/sim/runner.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { serialize } from '../src/core/save.js';
import { applySnapshot, decodeReports, emptyReports, encodeReports, mergeReports, takeSnapshot } from '../src/core/snapshot.js';
import { COMMANDS, runCommand } from '../src/core/commands.js';
import { createRunner, STEP } from '../src/sim/runner.js';
import { addTransport } from '../src/core/transport.js';
import { loadData } from './helpers.js';

const data = loadData({ rivals: true });

test('Abbild: über die Thread-Grenze kopiert, ergibt es dasselbe Spiel', () => {
  const game = createGame('sim', data);
  for (let i = 0; i < 40; i++) simulate(game, 1);
  const base = createGame('sim', data); // Oberfläche: eigene Welt aus demselben Seed
  const mirror = applySnapshot(base, structuredClone(takeSnapshot(game)));
  assert.deepEqual(serialize(mirror), serialize(game));
  // Konkurrenten sind wieder Sichten auf das Spiel der Oberfläche
  const rival = mirror.rivals[0];
  assert.equal(rival.world, base.world);
  assert.equal(rival.nextId, mirror.nextId);
  assert.equal(Object.getPrototypeOf(rival), mirror);
  // Verweise bleiben erhalten: Belegung zeigt auf dieselben Gebäude
  const b = rival.buildings[0];
  assert.equal(mirror.occupancy.get(`${b.x},${b.y}`), b);
  // Besitzer der Gebiete kommen mit
  const own = base.world.territories.find((t) => t.id === rival.discovered[0]);
  assert.equal(own.owner, rival.id);
});

test('Abbild: Meldungen schicken Gebiete als Kennung', () => {
  const game = createGame('sim', data);
  const territory = game.world.territories[1];
  const reports = mergeReports(emptyReports(), { discovered: [territory], rivals: [{ kind: 'settled', rival: game.rivals[0], territory }] });
  const sent = structuredClone(encodeReports(reports, game.world));
  assert.equal(sent.discovered[0].tiles, undefined);
  const base = createGame('sim', data);
  const mirror = applySnapshot(base, structuredClone(takeSnapshot(game)));
  const back = decodeReports(sent, mirror);
  assert.equal(back.discovered[0], base.world.territories[1]);
  assert.equal(back.rivals[0].territory, base.world.territories[1]);
  assert.equal(back.rivals[0].rival, mirror.rivals[0]);
});

test('Befehle: einfache Ergebnisse, fehlende Objekte und unbekannte Befehle', () => {
  const game = createGame('sim', data);
  const harbor = game.buildings.find((b) => data.buildingById[b.type].harbor);
  const result = runCommand(game, 'pause', { id: harbor.id, paused: true });
  assert.equal(result.ok, false); // Hafen ist kein Betrieb
  assert.equal(typeof result.reason, 'string');
  assert.deepEqual(runCommand(game, 'upgrade', { id: -1 }), { ok: false, reason: 'Nicht mehr vorhanden' });
  assert.equal(runCommand(game, 'gibtsnicht').ok, false);
  const route = runCommand(game, 'routeNew');
  assert.ok(route.ok && game.routes.some((r) => r.id === route.id));
  assert.ok(runCommand(game, 'routeRename', { routeId: route.id, name: 'Nord' }).ok);
  assert.equal(game.routes.find((r) => r.id === route.id).name, 'Nord');
  // Ergebnisse lassen sich kopieren (gehen als Nachricht an die Oberfläche)
  const t = game.transports[0];
  for (const [name, args] of [['rename', { id: t.id, name: 'Möwe' }], ['autoSupply', { id: t.id, on: true }], ['fleetNew', { ids: [t.id] }], ['research', { id: 'caribbean_voyage' }]]) {
    assert.doesNotThrow(() => structuredClone(runCommand(game, name, args)), name);
  }
  assert.equal(t.name, 'Möwe');
  assert.equal(t.autoSupply, true);
  assert.ok(game.fleets.length === 1);
});

test('Befehle: Bauen über den Befehl wie direkt', () => {
  const game = createGame('sim', data);
  const harbor = game.buildings.find((b) => data.buildingById[b.type].harbor);
  const count = game.buildings.length;
  // Weg neben dem Hafen
  const spots = [[harbor.x - 1, harbor.y], [harbor.x + harbor.w, harbor.y], [harbor.x, harbor.y - 1], [harbor.x, harbor.y + harbor.h]];
  const placed = spots.some(([x, y]) => runCommand(game, 'place', { type: 'road', x, y }).ok);
  assert.ok(placed);
  assert.equal(game.buildings.length, count + 1);
  const road = game.buildings.at(-1);
  assert.ok(runCommand(game, 'demolish', { x: road.x, y: road.y }).ok);
  assert.equal(game.buildings.length, count);
  assert.ok(Object.keys(COMMANDS).length > 40);
});

test('Schleife: Schritte nach der Zeit, Tempo, Pause, verlorenes Spiel', () => {
  const game = createGame('sim', loadData());
  const runner = createRunner();
  runner.use(game);
  runner.take();
  runner.tick(0);
  runner.tick(250); // 0,25 s = ein Schritt
  assert.equal(game.time, STEP);
  runner.setSpeed(4, false);
  runner.tick(500);
  assert.equal(game.time, STEP * 5);
  assert.ok(runner.changed);
  runner.take();
  assert.equal(runner.changed, false);
  runner.setSpeed(1, true);
  runner.tick(750);
  assert.equal(game.time, STEP * 5);
  runner.setSpeed(1, false);
  runner.tick(60000); // lange Pause: höchstens 0,25 s nachholen
  assert.equal(game.time, STEP * 6);
  game.lost = true;
  runner.tick(60250);
  assert.equal(game.time, STEP * 6);
  // Befehl über die Schleife
  const t = addTransport(game, 'boat', game.transports[0].x, game.transports[0].y);
  assert.ok(runner.command('rename', { id: t.id, name: 'Test' }).ok);
  assert.equal(t.name, 'Test');
});

test('Schleife im Worker: lange Schritte gehen nicht verloren, aber höchstens 2 s Rückstand', () => {
  const game = createGame('sim2', loadData());
  const runner = createRunner({ maxElapsed: 1, maxBehind: 2 });
  runner.use(game);
  runner.tick(0);
  runner.tick(600); // ein Schritt dauerte 0,6 s: alles nachholen
  assert.equal(game.time, STEP * 2);
  runner.tick(60000); // lange Pause: höchstens 1 s
  assert.equal(game.time, STEP * 2 + 1);
});
