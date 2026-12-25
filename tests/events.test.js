import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBuilding, startGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { defenseRadius, houseFactor, productionFactor, setDifficulty, speedFactor, targetWeight, triggerEvent } from '../src/core/events.js';
import { taxOf } from '../src/core/money.js';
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

test('Randale: erst mit der Polizeiwache und nur bei schlechtem Wohlbefinden; Haus zahlt keine Steuern, springt über, Polizei beendet sie', () => {
  const wdata = loadData({ wellbeing: true });
  const game = startGame(makeWorld(), wdata);
  game.coins = 10000;
  const house = build(game, 'house', 4, 2);
  const neighbour = build(game, 'house', 6, 2);
  run(game, 2);
  house.wellbeing = -4;
  assert.equal(triggerEvent(game, 'riot'), null, 'vor der Polizeiwache keine Randale');
  game.unlocked.push('police_station');
  house.wellbeing = 0;
  neighbour.wellbeing = 0;
  assert.equal(triggerEvent(game, 'riot'), null, 'gutes Wohlbefinden: keine Randale');
  house.wellbeing = -4;
  const riot = wdata.eventById.riot;
  assert.equal(targetWeight(game, riot, house), 1 + (riot.start.wellbeingBelow + 4));
  const report = triggerEvent(game, 'riot');
  assert.equal(report.event.buildingId, house.id);
  assert.equal(taxOf(game, house), 0);
  const events = run(game, riot.spread.interval + 1);
  assert.ok(events.some((e) => e.kind === 'spread' && e.building === neighbour), 'springt aufs Nachbarhaus');
  game.events = [];
  addPolice(game);
  run(game, 1);
  house.wellbeing = -4;
  assert.equal(triggerEvent(game, 'riot', { buildingId: house.id }).event.defended, true, 'Polizei in Reichweite beendet sie');
});

test('Seuche: Bewohner sterben, Kranke arbeiten nicht und zahlen weniger; Badehaus senkt das Risiko; Arztpraxis dämmt ein', () => {
  const game = startGame(makeWorld(), data);
  game.coins = 10000;
  Object.assign(game.stock.test, { wood: 100, bricks: 50, schnapps: 100, fish: 100 });
  const house = build(game, 'house', 4, 2);
  house.residents = 10;
  run(game, 1);
  house.residents = 10;
  assert.equal(triggerEvent(game, 'plague'), null, 'vor der Heilkunde keine Seuche');
  game.unlocked.push('doctor', 'bathhouse');
  const plague = data.eventById.plague;
  const before = taxOf(game, house);
  const report = triggerEvent(game, 'plague', { buildingId: house.id });
  assert.equal(report.kind, 'started');
  assert.equal(house.residents, 10 - Math.ceil(10 * plague.kill));
  assert.equal(houseFactor(game, house, 'workersFactor'), 0);
  assert.ok(Math.abs(taxOf(game, house) - (before * house.residents / 10) * plague.taxFactor) < 1e-9);
  game.events = [];
  assert.equal(targetWeight(game, plague, house), 1);
  for (let x = 2; x <= 9; x++) build(game, 'road', x, 4);
  const bath = build(game, 'bathhouse', 2, 5);
  delete bath.site;
  run(game, 2);
  assert.equal(bath.status, 'working');
  assert.equal(targetWeight(game, plague, house), plague.near.find((n) => n.building === 'bathhouse').factor);
  const doctor = build(game, 'doctor', 6, 5);
  delete doctor.site;
  run(game, 2);
  assert.equal(triggerEvent(game, 'plague', { buildingId: house.id }).event.defended, true, 'Arztpraxis dämmt ein');
});

test('Seuche springt nur einmal über; ein genesenes Haus ist eine Zeit lang geschützt', () => {
  const game = startGame(makeWorld(), data);
  game.coins = 10000;
  Object.assign(game.stock.test, { wood: 100, bricks: 50 });
  const houses = [4, 6, 8, 10].map((x) => build(game, 'house', x, 2));
  game.unlocked.push('doctor');
  const plague = data.eventById.plague;
  triggerEvent(game, 'plague', { buildingId: houses[0].id });
  for (let t = 0; t < plague.duration * 2; t += 5) {
    run(game, 5);
    for (const ev of game.events) assert.ok((ev.spreads ?? 0) <= plague.spread.max, 'jeder Ausbruch springt höchstens einmal');
  }
  run(game, plague.duration * 3);
  assert.ok(houses[0].immune.plague > game.time - plague.duration * 4, 'genesenes Haus ist geschützt');
  const saved = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  assert.equal(saved.buildings.find((b) => b.id === houses[0].id).immune.plague, houses[0].immune.plague, 'Schutz wird gespeichert');
});

test('Brand: Schonfrist zu Spielbeginn (`notBefore`)', () => {
  const game = richGame();
  build(game, 'woodcutter', 3, 5);
  const fire = data.eventById.fire;
  assert.ok(fire.notBefore > 0);
  game.time = fire.notBefore - 1;
  assert.equal(triggerEvent(game, 'fire'), null, 'vor Ablauf der Schonfrist kein Brand');
  game.time = fire.notBefore;
  assert.equal(triggerEvent(game, 'fire')?.kind, 'started');
});
