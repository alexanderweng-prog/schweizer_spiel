import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { defenseRadius, productionFactor, setDifficulty, speedFactor, triggerEvent } from '../src/core/events.js';
import { deserialize, serialize } from '../src/core/save.js';
import { addPolice, loadData } from './helpers.js';
import { makeWorld } from './testMap.js';

const data = loadData();
const run = (game, seconds) => {
  const events = [];
  for (let t = 0; t < seconds; t += 0.5) events.push(...simulate(game, 0.5).events);
  return events;
};
const build = (game, type, x, y) => {
  const result = placeBuilding(game, type, x, y);
  assert.ok(result.ok, `${type}: ${result.reason}`);
  return result.building;
};
function richGame() {
  const game = startGame(makeWorld(), data);
  game.coins = 10000;
  game.stock.test.wood = 40;
  return game;
}

test('Ereignisdaten verweisen auf bekannte Gebäude und Rohstoffe', () => {
  for (const ev of data.events) {
    assert.ok(ev.weight > 0 && ev.duration > 0, ev.id);
    for (const r of ev.filter.nearResource || []) assert.ok(data.resourceById[r], `${ev.id}: ${r}`);
    if (ev.defense) for (const id of [].concat(ev.defense.building)) assert.ok(data.buildingById[id], ev.id);
  }
});

test('Friedlich: keine Ereignisse', () => {
  const game = richGame();
  build(game, 'woodcutter', 3, 5);
  assert.equal(game.nextEventAt, null);
  assert.deepEqual(run(game, 2000), []);
});

test('Schwer: Ereignisse kommen, und derselbe Seed ergibt denselben Verlauf', () => {
  const play = () => {
    const game = richGame();
    build(game, 'woodcutter', 3, 5);
    build(game, 'house', 4, 2);
    setDifficulty(game, 'hard');
    return run(game, 2000).map((r) => `${r.kind}:${r.event.type}`);
  };
  const first = play();
  assert.ok(first.some((r) => r.startsWith('started')), first.join());
  assert.deepEqual(play(), first);
});

test('Sturm halbiert Produktion und Schiffstempo im Gebiet', () => {
  const game = richGame();
  const cutter = build(game, 'woodcutter', 3, 5);
  assert.equal(triggerEvent(game, 'storm').kind, 'started');
  assert.equal(productionFactor(game, cutter), 0.5);
  assert.equal(speedFactor(game, game.transports[0]), 0.5);
  run(game, 61);
  assert.equal(productionFactor(game, cutter), 1, 'nach 60 s vorbei');
});

test('Wilde Tiere legen einen Betrieb still, ein Jäger in der Nähe verhindert es', () => {
  const game = richGame();
  const cutter = build(game, 'woodcutter', 3, 4);
  assert.ok(cutter.connected);
  triggerEvent(game, 'animals');
  assert.equal(productionFactor(game, cutter), 0);
  run(game, 1);
  assert.equal(cutter.status, 'disrupted');

  const other = richGame();
  build(other, 'woodcutter', 3, 5);
  build(other, 'hunter', 4, 2);
  assert.equal(triggerEvent(other, 'animals').kind, 'prevented');
  assert.equal(other.events.length, 0);
});

test('Missernte trifft nur Felder', () => {
  const game = richGame();
  const farm = build(game, 'potato_farm', 11, 5);
  const cutter = build(game, 'woodcutter', 3, 5);
  triggerEvent(game, 'harvest');
  assert.equal(productionFactor(game, farm), 0.3);
  assert.equal(productionFactor(game, cutter), 1);
});

test('Brand zerstört das Gebäude, ausser eine Feuerwache löscht', () => {
  const game = richGame();
  const house = build(game, 'house', 4, 2);
  triggerEvent(game, 'fire', { buildingId: house.id });
  const reports = run(game, 46);
  assert.equal(reports.at(-1).kind, 'destroyed');
  assert.ok(!game.buildings.includes(house));

  const other = richGame();
  const saved = build(other, 'house', 4, 2);
  build(other, 'fire_station', 2, 4);
  triggerEvent(other, 'fire', { buildingId: saved.id });
  assert.equal(other.events[0].defended, true);
  assert.equal(run(other, 11).at(-1).kind, 'ended');
  assert.ok(other.buildings.includes(saved));
});

test('Brand greift auf Nachbarn über, nicht auf entfernte Gebäude', () => {
  const game = richGame();
  const first = build(game, 'house', 4, 2);
  const neighbour = build(game, 'house', 6, 2);
  const far = build(game, 'house', 12, 2);
  triggerEvent(game, 'fire', { buildingId: first.id });
  const reports = run(game, 16);
  const spread = reports.find((r) => r.kind === 'spread');
  assert.ok(spread, reports.map((r) => r.kind).join());
  assert.equal(spread.building, neighbour);
  assert.ok(game.events.some((ev) => ev.buildingId === neighbour.id));
  assert.ok(!game.events.some((ev) => ev.buildingId === far.id));
  run(game, 60);
  assert.ok(!game.buildings.includes(first) && !game.buildings.includes(neighbour));
  assert.ok(game.buildings.includes(far));
});

test('Gelöschter Brand greift nicht über; Feuerwache hat eine Reichweite', () => {
  assert.equal(defenseRadius(data, 'fire_station'), data.eventById.fire.defense.radius);
  assert.equal(defenseRadius(data, 'house'), null);
  const game = richGame();
  const first = build(game, 'house', 4, 2);
  const neighbour = build(game, 'house', 6, 2);
  build(game, 'fire_station', 2, 4);
  triggerEvent(game, 'fire', { buildingId: first.id });
  const reports = run(game, 30);
  assert.ok(!reports.some((r) => r.kind === 'spread'));
  assert.ok(game.buildings.includes(first) && game.buildings.includes(neighbour));
});

test('Lager brennen nicht', () => {
  const game = richGame();
  assert.equal(triggerEvent(game, 'fire'), null);
});

test('Ereignisse und Zufallszustand werden gespeichert', () => {
  const game = richGame();
  build(game, 'woodcutter', 3, 5);
  setDifficulty(game, 'hard');
  triggerEvent(game, 'storm');
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  for (const key of ['difficulty', 'rngState', 'nextEventAt', 'events']) assert.deepEqual(loaded[key], game[key], key);
  assert.deepEqual(run(loaded, 1000), run(game, 1000));
});

test('Eine Feuerwache, die nach dem Ausbruch fertig wird, löscht den laufenden Brand', () => {
  const game = richGame();
  const house = build(game, 'house', 4, 2);
  triggerEvent(game, 'fire', { buildingId: house.id });
  run(game, 5);
  build(game, 'fire_station', 2, 4);
  const reports = run(game, 12);
  assert.ok(reports.some((r) => r.kind === 'responding'), reports.map((r) => r.kind).join());
  assert.equal(reports.at(-1).kind, 'ended');
  assert.ok(game.buildings.includes(house));
  assert.equal(game.events.length, 0);
});

test('Diebstahl gibt es erst mit der Polizeiwache; er nimmt einen Teil der grössten Ware, die Polizei verhindert ihn', () => {
  const game = startGame(makeWorld(), data);
  Object.assign(game.stock.test, { wood: 100, fish: 10 });
  assert.equal(triggerEvent(game, 'theft'), null, 'vor der Polizeiwache kein Diebstahl');
  game.unlocked.push('police_station');
  const report = triggerEvent(game, 'theft');
  assert.equal(report.kind, 'started');
  assert.deepEqual(report.event.stolen, { good: 'wood', amount: 20 });
  assert.equal(game.stock.test.wood, 80);
  game.events = [];
  addPolice(game);
  run(game, 1);
  const wood = game.stock.test.wood;
  assert.equal(triggerEvent(game, 'theft').kind, 'prevented');
  assert.equal(game.stock.test.wood, wood);
  assert.ok(data.tierById.tier3.services.some((s) => s.buildings.includes('police_station')), 'Arbeiter brauchen die Polizei');
  assert.ok(!data.tierById.tier2.services.some((s) => s.buildings.includes('police_station')), 'Bürger nicht');
});

test('Diebstahl: Polizeiwache der Karibik zählt als Abwehr', () => {
  const theft = loadData().events.find((e) => e.id === 'theft');
  assert.ok([].concat(theft.defense.building).includes('police_caribbean'));
  assert.ok([].concat(theft.requiresUnlocked).includes('police_caribbean'));
});
