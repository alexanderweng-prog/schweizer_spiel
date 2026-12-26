import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, createGame, findFreeSpot, placeBuilding, settleFrom } from '../src/core/game.js';
import { checkTierUnlocks } from '../src/core/progress.js';
import { simulate } from '../src/core/economy.js';
import { atMapEdge, edgeSpot, locationOf, startVoyage } from '../src/core/voyage.js';
import { addStop, assignTransport, canDockAt, createRoute, setRouteActive } from '../src/core/route.js';
import { isMoving, sendTransport } from '../src/core/transport.js';
import { isExplored, isVisible } from '../src/core/fog.js';
import { updatePirates } from '../src/core/pirates.js';
import { setDifficulty } from '../src/core/events.js';
import { mapAt, mapById } from '../src/core/world.js';
import { deserialize, serialize } from '../src/core/save.js';
import { loadData } from './helpers.js';

const data = loadData();
const caribbean = data.extraRegions.find((r) => r.id === 'caribbean');
const run = (game, seconds, step = 0.5) => {
  for (let t = 0; t < seconds; t += step) simulate(game, step);
};
const mapIdOf = (game, t) => mapAt(game.world, Math.floor(t.x), Math.floor(t.y))?.id;

// Schiff an die nächste Stelle des Kartenrands setzen (ohne Fahrt).
function toEdge(game, ship) {
  const spot = edgeSpot(game, ship);
  Object.assign(ship, { x: spot.x + 0.5, y: spot.y + 0.5, path: [] });
  return ship;
}

// Spiel mit Forschung und einem Handelsschiff, das schon in der Karibik liegt (an der Einfahrt).
function inCaribbean(seed = 'karibik') {
  const game = createGame(seed, data);
  game.researched.push('caribbean_voyage');
  const ship = game.transports[0];
  toEdge(game, ship);
  startVoyage(game, ship, 'caribbean');
  run(game, caribbean.travelTime + 1);
  return { game, ship };
}

test('Die Karibik ist eine eigene Seekarte rechts neben der Schweiz', () => {
  const game = createGame('karibik', data);
  const sea = mapById(game.world, 'caribbean');
  const swiss = mapById(game.world, 'swiss');
  assert.equal(sea.background, 'sea');
  assert.ok(sea.x >= swiss.x + swiss.width, 'rechts der Schweiz');
  assert.equal(sea.travelTime, caribbean.travelTime);
  for (const entry of caribbean.territories) {
    const t = game.world.territories.find((x) => x.id === entry.id);
    assert.equal(t.map, 'caribbean');
    assert.equal(mapAt(game.world, t.x, t.y), sea);
  }
  assert.ok(!game.discovered.some((id) => caribbean.territories.some((t) => t.id === id)), 'am Anfang unentdeckt');
  const middle = { x: sea.x + 5, y: sea.y + 5 };
  assert.ok(!isVisible(game, middle.x, middle.y), 'im Nebel');
});

test('Reise in die Karibik: erst nach der Forschung, Ankunft an der Einfahrt, zurück an der Austrittsstelle', () => {
  const game = createGame('karibik', data);
  const ship = game.transports[0];
  toEdge(game, ship);
  const exit = { x: ship.x, y: ship.y };
  assert.match(startVoyage(game, ship, 'caribbean').reason, /Fahrt in die Karibik/);
  game.researched.push('caribbean_voyage');
  assert.ok(startVoyage(game, ship, 'caribbean').ok);
  assert.equal(locationOf(game, ship), 'caribbean');
  run(game, caribbean.travelTime - 1);
  assert.ok(ship.voyage, 'noch unterwegs');
  run(game, 2);
  assert.ok(!ship.voyage && !ship.away);
  assert.equal(mapIdOf(game, ship), 'caribbean');
  assert.equal(game.tileAt(Math.floor(ship.x), Math.floor(ship.y)).terrain, 'sea');
  const sea = mapById(game.world, 'caribbean');
  assert.ok(ship.x - sea.x <= data.rules.mapEdge + 1, 'an der Westseite');
  assert.ok(atMapEdge(game, ship));
  assert.ok(isExplored(game, ship.x, ship.y), 'Nebel um das Schiff gelichtet');
  // Fahren auf der Karibik geht, über die Karte hinaus nicht.
  assert.ok(sendTransport(game, ship, sea.x + 20, Math.floor(ship.y)).ok);
  assert.match(sendTransport(game, ship, 10, 10).reason, /anderen Seekarte/);
  run(game, 10);
  toEdge(game, ship);
  const caribbeanExit = { x: ship.x, y: ship.y };
  assert.ok(startVoyage(game, ship, null).ok);
  run(game, caribbean.travelTime + 1);
  assert.equal(mapIdOf(game, ship), 'home');
  assert.deepEqual({ x: ship.x, y: ship.y }, exit, 'zurück an der Stelle, an der es die Heimat verlassen hat');
  toEdge(game, ship);
  startVoyage(game, ship, 'caribbean');
  run(game, caribbean.travelTime + 1);
  assert.deepEqual({ x: ship.x, y: ship.y }, caribbeanExit, 'in der Karibik dort, wo es zuletzt war');
});

test('In der Karibik entdecken Schiffe Inseln und besiedeln sie mit einem Hafen aus der Ladung', () => {
  const { game, ship } = inCaribbean();
  const palm = game.world.territories.find((t) => t.id === 'palm');
  const spot = palm.start;
  Object.assign(ship, { x: palm.x + spot.x + 0.5, y: palm.y + spot.y + 0.5, path: [] });
  // Das Schiff auf die nächste Wasserkachel beim Startplatz setzen
  let best = null;
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = Math.floor(ship.x) + dx;
      const y = Math.floor(ship.y) + dy;
      if (game.tileAt(x, y)?.terrain === 'sea' && (!best || Math.hypot(dx, dy) < best.d)) best = { x, y, d: Math.hypot(dx, dy) };
    }
  }
  Object.assign(ship, { x: best.x + 0.5, y: best.y + 0.5 });
  const found = simulate(game, 0.5).discovered.map((t) => t.id);
  assert.ok(found.includes('palm'));
  ship.cargo = { wood: 20 };
  const result = settleFrom(game, ship);
  assert.ok(result.ok, result.reason);
  const harbor = game.buildings.find((b) => b.type === 'harbor' && b.territoryId === 'palm');
  assert.ok(harbor);
  assert.ok(canDockAt(game, 'palm'));
});

test('Händler der Karibik: nach der Entdeckung als Halt wählbar, Route fährt über den Kartenrand hin', () => {
  const { game, ship } = inCaribbean();
  assert.ok(!canDockAt(game, 'freeport'), 'unentdeckt');
  game.discovered.push('freeport');
  assert.ok(canDockAt(game, 'freeport'));
  // Schiff zurück in die Heimat, dann Route Startinsel ↔ Freihafen
  toEdge(game, ship);
  startVoyage(game, ship, null);
  run(game, caribbean.travelTime + 1);
  const home = game.world.territories.find((t) => t.home);
  const route = createRoute(game);
  assert.ok(addStop(game, route, home.id).ok);
  assert.ok(addStop(game, route, 'freeport').ok);
  assignTransport(game, ship, route.id);
  ship.routeIndex = 1; // gleich zum Freihafen
  assert.ok(setRouteActive(route, true).ok);
  simulate(game, 0.5);
  assert.ok(isMoving(ship), 'fährt an den Rand');
  run(game, 1000); // Karten sind gross: erst an den Rand, dann die Reise
  const there = ship.voyage?.to === 'caribbean' || mapIdOf(game, ship) === 'caribbean';
  assert.ok(there, 'ist in die Karibik gereist');
  assert.ok(route.active, route.problem);
});

test('In der Karibik kommen Piraten häufiger, je Seekarte für sich', () => {
  const { game, ship } = inCaribbean();
  setDifficulty(game, 'normal');
  game.unlocked.push(data.rules.pirates.fromBuilding);
  game.pirates = [];
  game.nextPirateAt = {};
  updatePirates(game, 0.5);
  const delay = data.rules.pirates.firstDelay;
  assert.equal(game.nextPirateAt.home, game.time + delay);
  assert.equal(game.nextPirateAt.caribbean, game.time + delay / caribbean.pirateFactor);
  game.time = game.nextPirateAt.caribbean;
  updatePirates(game, 0.5);
  assert.equal(game.pirates.length, 1);
  assert.equal(mapIdOf(game, game.pirates[0]), 'caribbean', 'nahe dem eigenen Schiff in der Karibik');
  assert.ok(Math.hypot(game.pirates[0].x - ship.x, game.pirates[0].y - ship.y) <= data.rules.pirates.spawnDistance[1] + 8);
  game.time = game.nextPirateAt.home;
  updatePirates(game, 0.5);
  assert.equal(game.pirates.length, 1, 'in der Heimat ist kein eigenes Schiff auf See (das Boot ist in der Karibik)');
});

test('Spielstand: Schiff in der Karibik und Nebel bleiben erhalten', () => {
  const { game, ship } = inCaribbean();
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data, game.world);
  const again = loaded.transports.find((t) => t.id === ship.id);
  assert.equal(mapIdOf(loaded, again), 'caribbean');
  assert.ok(isExplored(loaded, ship.x, ship.y));
  assert.deepEqual(again.exits, ship.exits);

  assert.ok(isVisible(loaded, mapById(game.world, 'swiss').x + 2, 2), 'Landkarte ohne Nebel');
});

test('Gebäude der Karibik: Hafen, Lager, Weg, Holzfäller, Fischer, Sägewerk, Anlegestelle, Werft', () => {
  const ids = data.buildings.filter((b) => b.maps?.includes('caribbean')).map((b) => b.id).sort();
  for (const id of ['dock', 'fisher', 'harbor', 'road', 'sawmill', 'shipyard', 'warehouse', 'woodcutter', 'hut', 'rum_distillery', 'cigar_factory']) {
    assert.ok(ids.includes(id), id);
  }
  assert.ok(!data.buildingById.house.maps, 'das Wohnhaus der Heimat gibt es in der Karibik nicht');
});

// --- Schritt 2: Stufen, Vorkommen und Ketten der Karibik ---

const CARIBBEAN_ONLY = ['pearls', 'sulfur', 'sugarcane', 'tobacco', 'cotton', 'cocoa', 'coffee', 'mahogany'];

test('Karibik-Vorkommen liegen nur in der Karibik; jede Sorte gibt es auf mindestens einer Insel', () => {
  for (const seed of ['karibik', 'a', 'b', 'c']) {
    const game = createGame(seed, data);
    const found = new Set();
    for (const t of game.world.territories) {
      if (t.offMap) continue;
      const here = new Set(t.resource.filter(Boolean));
      if (t.map === 'caribbean') here.forEach((r) => found.add(r));
      else for (const id of CARIBBEAN_ONLY) assert.ok(!here.has(id), `${id} auf ${t.name}`);
    }
    for (const id of CARIBBEAN_ONLY) assert.ok(found.has(id), `${seed}: ${id} fehlt`);
  }
});

test('Jedes Karibik-Vorkommen hat einen Betrieb, der es abbaut', () => {
  for (const id of CARIBBEAN_ONLY) {
    const type = data.buildings.find((b) => b.nearResource?.id === id);
    assert.ok(type, id);
    assert.deepEqual(type.maps, ['caribbean']);
    assert.equal(type.unlock.research, 'caribbean_voyage');
  }
});

test('Stufen der Karibik: Tagelöhner → Pflanzer, eigene Kette neben der Heimat', () => {
  assert.deepEqual(['ctier1', 'ctier2'].map((id) => data.tierById[id].name), ['Tagelöhner', 'Pflanzer']);
  assert.equal(data.tierById.ctier1.upgrade.to, 'ctier2');
  assert.deepEqual(data.tierById.ctier1.needs.map((n) => n.good), ['fish', 'bananas']);
  assert.deepEqual(data.tierById.ctier2.needs.map((n) => n.good), ['fish', 'bananas', 'tomatoes', 'rum']);
  assert.equal(data.buildingById.hut.tier, 'ctier1');
  assert.ok(!data.tiers.some((t) => t.upgrade?.to === 'ctier1'), 'keine Heimatstufe steigt in die Karibik auf');
});

test('Heimat: Arbeiter brauchen Rum, Handwerker Rum und Zigarren', () => {
  const goods = (id) => data.tierById[id].needs.map((n) => n.good);
  assert.ok(goods('tier3').includes('rum') && !goods('tier3').includes('cigars'));
  assert.ok(goods('tier4').includes('rum') && goods('tier4').includes('cigars'));
});

test('Ein Pflanzer-Haus schaltet nur Karibik-Gebäude frei, keine der Heimatstufen (Fähranleger braucht Handwerker)', () => {
  const game = createGame('karibik', data);
  const house = game.buildings.find((b) => b.tier) || { tier: null };
  game.buildings.push({ ...house, id: 999, type: 'hut', tier: 'ctier2', residents: 10 });
  assert.deepEqual(checkTierUnlocks(game).map((t) => t.id), ['ferry_pier_caribbean', 'coast_cannon_caribbean', 'cotton_weaving_caribbean', 'school_caribbean', 'coffee_roaster_caribbean', 'mahogany_sawmill_caribbean', 'charcoal_kiln_caribbean', 'saltpeter_works_caribbean', 'powder_mill_caribbean']);
  assert.ok(!game.unlocked.includes('ferry_pier'));
});

test('Karibik besiedeln, Hütte bauen; Rum- und Zigarrenkette in den Daten', () => {
  const { game, ship } = inCaribbean();
  game.discovered.push('palm');
  for (const b of data.buildings) if (b.unlock?.research === 'caribbean_voyage') game.unlocked.push(b.id);
  const palm = game.world.territories.find((t) => t.id === 'palm');
  // Schiff auf die Wasserkachel beim Startplatz setzen und von dort einen Hafen bauen
  const sx = palm.x + palm.start.x;
  const sy = palm.y + palm.start.y;
  let best = null;
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (game.tileAt(sx + dx, sy + dy)?.terrain === 'sea' && (!best || Math.hypot(dx, dy) < best.d)) best = { x: sx + dx, y: sy + dy, d: Math.hypot(dx, dy) };
    }
  }
  Object.assign(ship, { x: best.x + 0.5, y: best.y + 0.5, path: [], cargo: { wood: 40 } });
  const harbor = settleFrom(game, ship);
  assert.ok(harbor.ok, harbor.reason);
  const spot = harbor.building;
  game.stock.palm.wood = 20;
  const near = findFreeSpot(game, 'hut', spot.x + 3, spot.y, 10);
  assert.ok(near, 'Platz für eine Hütte');
  assert.ok(canPlace(game, 'hut', near.x, near.y).ok);
  assert.match(canPlace(game, 'house', near.x, near.y).reason || '', /Karte|hier|nicht/);
  const hut = placeBuilding(game, 'hut', near.x, near.y);
  assert.ok(hut.ok, hut.reason);
  assert.equal(hut.building.tier, 'ctier1');
  const rum = data.buildingById.rum_distillery.production;
  assert.deepEqual([Object.keys(rum.inputs), Object.keys(rum.outputs)], [['sugarcane'], ['rum']]);
  const cigars = data.buildingById.cigar_factory.production;
  assert.deepEqual([Object.keys(cigars.inputs), Object.keys(cigars.outputs)], [['tobacco'], ['cigars']]);
  assert.deepEqual(Object.keys(data.buildingById.cotton_weaving.production.inputs), ['cotton']);
});

test('Baumwollweberei gibt es in der Heimat und in der Karibik (dort mit Pflanzern)', () => {
  const weaving = data.buildings.filter((b) => b.production?.inputs?.cotton);
  const maps = weaving.flatMap((b) => b.maps || ['home']).sort();
  assert.deepEqual(maps, ['caribbean', 'home']);
  assert.equal(loadData({ workers: true }).buildingById.cotton_weaving_caribbean.workers.tier, 'ctier2');
});

test('Weiterverarbeitung in der Heimat: Kaffee, Möbel, Schmuck, Schwarzpulver', () => {
  const chain = { coffee_roaster: ['coffee', 'roasted_coffee'], furniture_workshop: ['mahogany_boards', 'furniture'], goldsmith: ['pearls', 'jewelry'], powder_mill: ['sulfur', 'gunpowder'] };
  for (const [id, [input, output]] of Object.entries(chain)) {
    const type = data.buildingById[id];
    assert.ok(!type.maps, `${id} steht nur in der Heimat`);
    assert.ok(input in type.production.inputs && output in type.production.outputs, id);
  }
  assert.equal(data.goodById.coffee.name, 'Kaffeebohnen');
  assert.equal(data.goodById.roasted_coffee.name, 'Kaffee');
  assert.ok(!('gunpowder' in data.buildingById.cannon_foundry.production.inputs), 'Pulver ist Munition, kein Gussmaterial');
  assert.equal(data.transportById.warship.weapon.ammo.good, 'gunpowder', 'Kriegsschiff verschiesst Schwarzpulver');
  assert.ok('saltpeter' in data.buildingById.powder_mill.production.inputs, 'Schwarzpulver braucht Salpeter');
  const needs = (tier) => data.tierById[tier].needs.map((n) => n.good);
  for (const good of ['roasted_coffee', 'furniture']) assert.ok(needs('tier4').includes(good) && needs('tier5').includes(good), good);
  assert.ok(needs('tier5').includes('jewelry') && !needs('tier4').includes('jewelry'), 'Schmuck nur für Ingenieure');
  const trader = data.region.territories.find((t) => t.trader?.sells.rum).trader;
  for (const good of ['roasted_coffee', 'furniture', 'jewelry', 'gunpowder']) assert.ok(trader.sells[good] > trader.buys[good], `Händler überbrückt ${good}`);
});

test('Karibik-Stufen: Tagelöhner → Pflanzer → Kaufleute → Grundbesitzer, alle Waren dort herstellbar', () => {
  const chain = data.tiers.filter((t) => t.map === 'caribbean').map((t) => t.id);
  assert.deepEqual(chain, ['ctier1', 'ctier2', 'ctier3', 'ctier4']);
  assert.equal(data.tierById.ctier2.upgrade.to, 'ctier3');
  assert.equal(data.tierById.ctier3.upgrade.to, 'ctier4');
  const there = data.buildings.filter((b) => (b.maps || []).includes('caribbean'));
  for (const id of chain) {
    for (const need of data.tierById[id].needs) {
      assert.ok(there.some((b) => b.production?.outputs?.[need.good]), `${id}: ${need.good}`);
    }
    // Einrichtungen der Karibik-Stufen stehen nur in der Karibik
    for (const s of data.tierById[id].services || []) {
      for (const b of [...s.buildings, ...(s.before?.buildings || [])]) assert.ok(there.some((t) => t.id === b), b);
    }
  }
  // Betriebe dort arbeiten mit Leuten der Karibik-Stufen
  for (const b of there) if (b.workers && b.id !== 'shipyard') assert.ok(chain.includes(b.workers.tier) || b.workers.tier === 'tier1', b.id);
  assert.ok((data.buildingById.fire_station.maps || []).includes('caribbean'));
});

test('Kaufleute schalten Polizeiwache, Universität, Möbelschreinerei und Goldschmiede der Karibik frei', () => {
  const game = createGame('karibik', data);
  const house = game.buildings.find((b) => b.tier) || {};
  game.buildings.push({ ...house, id: 999, type: 'hut', tier: 'ctier3', residents: 20 });
  const ids = checkTierUnlocks(game).map((t) => t.id);
  for (const id of ['police_caribbean', 'university_caribbean', 'furniture_workshop_caribbean', 'goldsmith_caribbean', 'school_caribbean']) {
    assert.ok(ids.includes(id), id);
  }
});

test('Karibik: Holzfäller und Hafenleute zählen als Tagelöhner, in der Heimat bleiben es Bauern', async () => {
  const { workforceOf, workforceFactor, localTier } = await import('../src/core/workforce.js');
  const wdata = loadData({ workers: true });
  const game = createGame('karibik', wdata);
  const home = game.buildings.find((b) => b.type === 'harbor');
  const isle = game.world.territories.find((t) => t.map === 'caribbean' && !t.trader);
  assert.equal(localTier(game, 'tier1', isle.id), 'ctier1');
  assert.equal(localTier(game, 'tier1', home.territoryId), 'tier1');
  const fake = (type, extra) => ({ id: game.buildings.length + 900, type, territoryId: isle.id, x: 0, y: 0, w: 2, h: 2, connected: true, ...extra });
  game.buildings.push(fake('harbor', { residents: 10 }), fake('woodcutter'), fake('banana_plantation'));
  const w = workforceOf(game, isle.id);
  assert.equal(w.ctier1.available, 10);
  assert.equal(w.ctier1.needed, wdata.buildingById.woodcutter.workers.count + wdata.buildingById.banana_plantation.workers.count);
  assert.equal(w.tier1, w.ctier1);
  assert.ok(workforceFactor(w, wdata.buildingById.woodcutter) > 0);
});

test('Karibik: Baumwollweberei ohne Dampfmaschine ab Pflanzern, Goldbarren im Freihafen', () => {
  const weaving = data.buildingById.cotton_weaving_caribbean;
  assert.equal(weaving.unlock.tier, 'ctier2');
  assert.ok(!weaving.cost.steam_engine);
  const port = caribbean.territories.find((t) => t.trader);
  assert.ok(port.trader.sells.gold_bars > 0);
});

test('Karibik: Gold der Vulkaninsel → Goldmine → Goldschmelze (mit Holz) → Goldschmiede', () => {
  assert.ok(caribbean.territories.find((t) => t.id === 'volcano').resources.includes('gold'));
  const mine = data.buildingById.gold_mine_caribbean;
  const smelter = data.buildingById.gold_smelter_caribbean;
  assert.equal(mine.nearResource.id, 'gold');
  assert.deepEqual(Object.keys(smelter.production.inputs).sort(), ['gold_ore', 'wood']);
  assert.ok(smelter.production.outputs.gold_bars && data.buildingById.goldsmith_caribbean.production.inputs.gold_bars);
  for (const b of [mine, smelter]) assert.deepEqual(b.maps, ['caribbean']);
});

test('Fähranleger der Karibik: verbindet nur Karibik-Inseln, frei ab Pflanzern', async () => {
  const { ferryGroup, workforceOf } = await import('../src/core/workforce.js');
  const pier = data.buildingById.ferry_pier_caribbean;
  assert.ok(pier.ferry && pier.unlock.tier === 'ctier2' && pier.maps.includes('caribbean'));
  const game = createGame('faehre', data);
  const isles = game.world.territories.filter((t) => t.map === 'caribbean' && !t.trader).slice(0, 2);
  const homeIsle = game.world.territories.find((t) => t.home);
  const add = (type, territoryId, extra = {}) => game.buildings.push({ id: game.buildings.length + 900, type, territoryId, x: 0, y: 0, w: 1, h: 1, connected: true, ...extra });
  add('ferry_pier_caribbean', isles[0].id);
  add('ferry_pier_caribbean', isles[1].id);
  add('ferry_pier', homeIsle.id);
  assert.deepEqual(ferryGroup(game, isles[0].id).sort(), isles.map((t) => t.id).sort());
  assert.deepEqual(ferryGroup(game, homeIsle.id), [homeIsle.id], 'Heimat bleibt für sich');
  add('hut', isles[1].id, { tier: 'ctier1', residents: 5 });
  assert.equal(workforceOf(game, isles[0].id).ctier1.available, 5, 'Tagelöhner der anderen Insel arbeiten mit');
});

test('Schwarzpulver in der Karibik: Köhlerei (Holz → Kohle), Salpetersiederei, Pulvermühle, frei ab Pflanzern', () => {
  const kiln = data.buildingById.charcoal_kiln_caribbean;
  const mill = data.buildingById.powder_mill_caribbean;
  assert.deepEqual(Object.keys(kiln.production.inputs), ['wood']);
  assert.deepEqual(Object.keys(kiln.production.outputs), ['coal']);
  assert.deepEqual(Object.keys(mill.production.inputs).sort(), ['coal', 'saltpeter', 'sulfur']);
  for (const id of ['mahogany_sawmill_caribbean', 'charcoal_kiln_caribbean', 'saltpeter_works_caribbean', 'powder_mill_caribbean']) {
    const b = data.buildingById[id];
    assert.deepEqual(b.maps, ['caribbean'], id);
    assert.equal(b.unlock.tier, 'ctier2', id);
  }
});

test('Edelholzsägewerk (Karibik): Edelholz → Edelholzbretter; Möbelschreinereien brauchen Bretter statt Edelholz', () => {
  const mill = data.buildingById.mahogany_sawmill_caribbean;
  assert.deepEqual(mill.maps, ['caribbean']);
  assert.deepEqual(Object.keys(mill.production.inputs), ['mahogany']);
  assert.deepEqual(Object.keys(mill.production.outputs), ['mahogany_boards']);
  for (const id of ['furniture_workshop', 'furniture_workshop_caribbean']) {
    const inputs = data.buildingById[id].production.inputs;
    assert.ok('mahogany_boards' in inputs && !('mahogany' in inputs), id);
  }
});
