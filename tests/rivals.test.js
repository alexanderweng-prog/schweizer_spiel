import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, createGame } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { allBuildings, buildingOwner, islandsOf, ownerOf } from '../src/core/rivals.js';
import { tradeTrip, trySettle } from '../src/core/rivalAi.js';
import { exposedShips } from '../src/core/pirates.js';
import { buyWarship, warshipPrice } from '../src/core/rivalShips.js';
import { addStop, assignTransport, canDockAt, createRoute, setOrder, setRouteActive } from '../src/core/route.js';
import { addTransport } from '../src/core/transport.js';
import { dockedAt, loadGood, unloadGood } from '../src/core/trade.js';
import { loadData } from './helpers.js';
import { triggerEvent } from '../src/core/events.js';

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
  const [ship] = rival.transports;
  assert.ok(ship.job != null && ship.path.length > 0, 'ein sichtbares Schiff fährt hin');
  assert.ok(ship.cargo.wood > 0, 'mit der Ladung an Bord');
  run(game, 300);
  assert.equal(ship.job, null, 'Schiff ist angekommen');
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

test('Handel am Hafen eines Konkurrenten: Preise nach Vorrat, Ware und Münzen wechseln, Ansehen steigt', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [island] = islandsOf(rival);
  const harbor = rival.buildings.find((b) => data.buildingById[b.type].harbor);
  game.discovered.push(island.id);
  const ship = addTransport(game, 'boat', harbor.x + 0.5, harbor.y + 0.5);
  game.stock[island.id].fish = 100;
  const dock = dockedAt(game, ship);
  assert.equal(dock.rival, rival);
  assert.ok(dock.market.sells.fish > 0, 'verkauft Fisch, den er übrig hat');
  const cheap = dock.market.sells.fish;
  game.stock[island.id].fish = 35;
  rival.ai.market.key = null;
  assert.ok(!(dockedAt(game, ship).market.sells.fish < cheap), 'wenig Vorrat: nicht billiger');
  game.stock[island.id].fish = 100;
  rival.ai.market.key = null;
  const coins = { player: game.coins, rival: rival.coins };
  const result = loadGood(game, ship, 'fish', 5);
  assert.equal(result.moved, 5);
  assert.equal(game.stock[island.id].fish, 95);
  assert.ok(game.coins < coins.player);
  assert.equal(rival.coins - coins.rival, coins.player - game.coins);
  assert.ok(rival.reputation > 50);
  // Er kauft Holz, das er für seine Bauten braucht und kaum hat.
  game.stock[island.id].wood = 0;
  ship.cargo.wood = 10;
  rival.ai.market.key = null;
  assert.ok(dockedAt(game, ship).market.buys.wood > 0);
  assert.equal(unloadGood(game, ship, 'wood', 5).moved, 5);
  assert.equal(game.stock[island.id].wood, 5);
  // Feindlich: kein Handel.
  rival.reputation = 0;
  rival.ai.market.key = null;
  assert.equal(loadGood(game, ship, 'fish', 5).ok, false);
});

test('Ansehen sinkt, wenn der Spieler auf der Karte eines Konkurrenten eine Insel besiedelt', () => {
  const game = createGame('rivals', data);
  run(game, 2);
  const rival = game.rivals.find((r) => r.map === 'home');
  const before = rival.reputation;
  const free = game.world.territories.find((t) => t.map === 'home' && t.random && !t.owner);
  const harbor = data.buildings.find((b) => b.harbor);
  game.buildings.push({ id: game.nextId++, type: harbor.id, x: free.x, y: free.y, w: 2, h: 2, territoryId: free.id });
  run(game, 2);
  assert.ok(rival.reputation < before);
});

test('Schiffe der Konkurrenten: Piraten können sie versenken, die Ladung treibt im Meer', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [home] = islandsOf(rival);
  Object.assign(game.stock[home.id], { wood: 100, fish: 50 });
  rival.ai.crowded = true;
  rival.ai.nextSettle = 0;
  const target = trySettle(rival);
  const [ship] = rival.transports;
  run(game, 5);
  assert.ok(exposedShips(game).includes(ship), 'unterwegs angreifbar');
  ship.hull = 0;
  run(game, 1);
  assert.equal(rival.transports.length, 0, 'gesunken');
  assert.equal(rival.ai.voyages.length, 0, 'Fahrt fällt aus');
  assert.ok(game.flotsam.some((f) => f.goods.wood > 0), 'Ladung ist Treibgut');
  run(game, 300);
  assert.equal(target.owner, null, 'Insel bleibt frei');
});

test('Wer einen Piraten versenkt, der ein Schiff eines Konkurrenten jagt, gewinnt Ansehen', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [ship] = rival.transports;
  const before = rival.reputation;
  game.pirates.push({ id: game.nextId++, type: 'pirate_ship', name: 'Pirat', x: ship.x + 3, y: ship.y, path: [], cargo: {}, hull: 0, lastHitByPlayer: true, reload: 0, spawnedAt: 0, targetId: ship.id, retargetAt: 99999, seen: true });
  const { naval } = simulate(game, 1);
  assert.ok(naval.some((r) => r.kind === 'rivalHelped' && r.rival === rival));
  assert.ok(rival.reputation > before);
});

test('Spielstand: Schiffe der Konkurrenten und ihre Fahrten bleiben erhalten', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [home] = islandsOf(rival);
  Object.assign(game.stock[home.id], { wood: 100, fish: 50 });
  rival.ai.crowded = true;
  rival.ai.nextSettle = 0;
  const target = trySettle(rival);
  run(game, 10);
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), data);
  const ship = loaded.rivals[0].transports[0];
  assert.equal(ship.x, rival.transports[0].x);
  assert.ok(ship.path.length > 0);
  run(loaded, 300);
  assert.equal(loaded.world.territories.find((t) => t.id === target.id).owner, rival.id);
});

test('Konkurrenten handeln mit dem Händler: Überschuss verkaufen, Knappes kaufen, mit eigenem Schiff', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [home] = islandsOf(rival);
  Object.assign(game.stock[home.id], { wood: 0, fish: 150 });
  rival.coins = 2000;
  tradeTrip(rival);
  const v = rival.ai.voyages.find((x) => x.trade);
  assert.ok(v, 'Fahrt zum Händler geplant');
  assert.ok(v.goods.fish > 0, 'Fisch zum Verkauf an Bord');
  assert.ok(v.trade.buy.wood > 0, 'Holz auf der Einkaufsliste');
  const fishLeft = game.stock[home.id].fish;
  assert.ok(fishLeft < 150);
  let back = false;
  for (let t = 0; t < 900 && !back; t++) {
    simulate(game, 1);
    back = !rival.ai.voyages.includes(v);
  }
  assert.ok(back, 'zurück');
  assert.ok(game.stock[home.id].wood > 0, 'gekauftes Holz ist angekommen');
});

test('Ereignisse treffen auch Konkurrenten; nach einem Brand baut er eine Feuerwache in die Nähe', () => {
  const game = createGame('rivals', data);
  run(game, 600);
  const rival = game.rivals.find((r) => r.buildings.some((b) => b.tier));
  const house = rival.buildings.find((b) => b.tier);
  const report = triggerEvent(rival, 'fire', { buildingId: house.id });
  assert.equal(report.kind, 'started');
  assert.equal(game.events.length, 0, 'nicht beim Spieler');
  rival.coins += 2000;
  run(game, 20);
  assert.ok(rival.events.length >= 2, 'der Brand springt über');
  assert.ok(rival.ai.threats.some((x) => x.type === 'fire'), 'Brand gemerkt');
  run(game, 300);
  const station = rival.buildings.find((b) => b.type === 'fire_station');
  assert.ok(station, 'Feuerwache gebaut');
  assert.ok(Math.hypot(station.x - house.x, station.y - house.y) <= data.eventById.fire.defense.radius + 2, 'in der Nähe des Brandes');
});

test('Handelsroute mit Halt am Hafen eines Konkurrenten: dort kaufen, zu Hause entladen', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [island] = islandsOf(rival);
  const home = game.world.territories.find((t) => t.home);
  assert.equal(canDockAt(game, island.id), false, 'unentdeckt kein Halt');
  game.discovered.push(island.id);
  assert.ok(canDockAt(game, island.id));
  game.stock[island.id].fish = 300;
  const harbor = rival.buildings.find((b) => data.buildingById[b.type].harbor);
  const ship = addTransport(game, 'boat', harbor.x + 0.5, harbor.y + 0.5);
  const route = createRoute(game);
  assert.ok(addStop(game, route, island.id).ok);
  assert.ok(addStop(game, route, home.id).ok);
  setOrder(route, 0, 'fish', { load: 10 });
  setOrder(route, 1, 'fish', { unload: true });
  assert.ok(setRouteActive(route, true).ok);
  assignTransport(game, ship, route.id);
  const coins = game.coins;
  const fish = game.stock[home.id].fish || 0;
  run(game, 2);
  assert.ok(game.coins < coins, 'am Hafen des Konkurrenten gekauft');
  assert.equal(ship.cargo.fish, 10);
  for (let t = 0; t < 900 && ship.cargo.fish; t++) simulate(game, 1);
  assert.ok((game.stock[home.id].fish || 0) > fish, 'zu Hause entladen');
});

test('Kriegsschiff eines Konkurrenten: kauft es mit viel Geld, wenn Piraten aktiv sind, und greift Piraten an', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  assert.equal(buyWarship(rival, true), null, 'ohne Forschung kein Kriegsschiff');
  rival.researched.push(data.transportById.warship.unlock.research);
  const price = warshipPrice(rival);
  assert.ok(price > data.transportById.warship.cost.coins);
  rival.coins = 100;
  assert.equal(buyWarship(rival, true), null, 'zu wenig Geld');
  rival.coins = 20000;
  assert.equal(buyWarship(rival, false), null, 'ohne Piraten keins');
  const warship = buyWarship(rival, true);
  assert.ok(warship?.guard, 'gekauft');
  assert.ok(rival.coins <= 20000 - price);
  assert.ok(warship.cargo.gunpowder > 0, 'mit Pulver');
  const [merchant] = rival.transports.filter((s) => !s.guard);
  const pirate = { id: game.nextId++, type: 'pirate_ship', name: 'Pirat', x: merchant.x + 8, y: merchant.y, path: [], cargo: {}, hull: 100, reload: 0, spawnedAt: game.time, targetId: null, retargetAt: 99999, seen: true };
  game.pirates.push(pirate);
  run(game, 60);
  assert.ok(!game.pirates.includes(pirate) || pirate.hull < 100, 'Pirat beschossen');
});
