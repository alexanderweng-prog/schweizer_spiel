import { countResources } from '../src/core/fairness.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, createGame, placeBuilding, removeBuilding } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { allBuildings, buildingOwner, islandsOf, ownerOf, rivalMarket, startOf } from '../src/core/rivals.js';
import { cancelTreaty, isHostile, signTreaty, treatyOf, treatyStatus, updateTreaty } from '../src/core/treaty.js';
import { ammoGoods, coastGunWanted, colonyMaps, findSpot, grantColonyResearch, tryColony, gunSpot, materials, rescue, researchGoals, tradeTrip, trySettle } from '../src/core/rivalAi.js';
import { exposedShips } from '../src/core/pirates.js';
import { orderShips, wantsWarship } from '../src/core/rivalShips.js';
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

test('Konkurrenten beginnen auf ihrer festen Startinsel, die ihnen gehört und alles für den Anfang hat', () => {
  const game = createGame('rivals', data);
  assert.equal(game.rivals.length, data.rivals.list.length);
  for (const rival of game.rivals) {
    const [island] = islandsOf(rival);
    assert.equal(island.rivalStart, rival.id, `${rival.name}: feste Startinsel`);
    const res = countResources(island);
    for (const id of ['forest', 'farmland', 'fish']) assert.ok(res[id] > 0, `${rival.name}: ${id} vorhanden`);
    assert.ok(island.width * island.height >= 70 * 70, `${rival.name}: genug Platz`);
    assert.equal(island.map, rival.map);
    assert.equal(ownerOf(game, island), rival);
    assert.ok(rival.buildings.some((b) => data.buildingById[b.type].harbor));
    assert.equal(game.stock[island.id].wood, startOf(game, data.rivals.list.find((d) => d.id === rival.id)).goods.wood);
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
  for (let t = 0; t < 1200 && target.owner !== rival.id; t++) simulate(game, 1);
  assert.equal(target.owner, rival.id, 'Schiff ist angekommen');
  assert.ok(islandsOf(rival).includes(target));
});

test('Besiedlung: Fehlt der ersten Insel das Material, fährt er von einer anderen eigenen Insel los', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const [home] = islandsOf(rival);
  Object.assign(game.stock[home.id], { wood: 100, fish: 50 });
  rival.ai.crowded = true;
  rival.ai.nextSettle = 0;
  const first = trySettle(rival);
  for (let t = 0; t < 1200 && first.owner !== rival.id; t++) simulate(game, 1);
  assert.equal(first.owner, rival.id);
  game.stock[home.id].wood = 0;
  game.stock[first.id].wood = 50;
  rival.coins = 2000;
  rival.ai.crowded = true;
  rival.ai.nextSettle = 0;
  const second = trySettle(rival);
  assert.ok(second, 'trotz leerer erster Insel');
  assert.equal(rival.ai.voyages.find((v) => v.settle === second.id).from, first.id);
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
  // Ein Haus mit Nachbargebäude in Sprungweite, damit der Brand überspringen kann.
  const near = (a, b) => a !== b && !b.site && data.buildingById[b.type].category !== 'road' && b.type !== 'road' && !data.buildingById[b.type].warehouse
    && Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h)) <= data.eventById.fire.spread.distance;
  // Vorsorgliche Feuerwachen abreissen, sonst wird der Brand sofort gelöscht.
  for (const r of game.rivals) for (const b of r.buildings.filter((x) => x.type === 'fire_station')) removeBuilding(r, b);
  const rival = game.rivals.find((r) => islandsOf(r)[0]?.map !== 'caribbean' && r.buildings.some((h) => h.tier && r.buildings.some((b) => near(h, b))));
  const house = rival.buildings.find((h) => h.tier && rival.buildings.some((b) => near(h, b)));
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

test('Nach Randale baut der Konkurrent eine Polizeiwache in die Nähe, auch mit Schulden', () => {
  const game = createGame('rivals', data);
  run(game, 600);
  const rival = game.rivals.find((r) => islandsOf(r)[0]?.map !== 'caribbean');
  const [island] = islandsOf(rival);
  if (!rival.unlocked.includes('police_station')) rival.unlocked.push('police_station');
  game.stock[island.id].wood = 50;
  game.stock[island.id].bricks = 50;
  const house = rival.buildings.find((h) => h.tier && h.territoryId === island.id);
  assert.equal(triggerEvent(rival, 'riot', { buildingId: house.id }).kind, 'started');
  rival.coins = -5000; // Randale kostet Steuern; ohne Abwehr käme er nie aus den Schulden
  run(game, 300);
  assert.ok(rival.ai.threats?.some((x) => x.type === 'riot') || rival.buildings.some((b) => b.type === 'police_station'), 'Randale gemerkt');
  const station = rival.buildings.find((b) => b.type === 'police_station');
  assert.ok(station, 'Polizeiwache gebaut');
  assert.ok(Math.hypot(station.x - house.x, station.y - house.y) <= data.eventById.riot.defense.radius + 2, 'in der Nähe der Randale');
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

test('Werft eines Konkurrenten: baut Kriegsschiffe aus eigenem Vorrat, wenn Piraten aktiv sind; das Schiff greift Piraten an', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const home = islandsOf(rival)[0];
  rival.coins = 20000;
  assert.equal(wantsWarship(rival, true), false, 'ohne Forschung kein Kriegsschiff');
  rival.researched.push(data.transportById.warship.unlock.research, 'shipbuilding');
  rival.unlocked.push('shipyard');
  assert.equal(wantsWarship(rival, false), false, 'ohne Piraten keins');
  assert.ok(wantsWarship(rival, true));
  // Werft an die Küste setzen (fertig, ohne Baustelle).
  let yard = null;
  for (let y = home.y; y < home.y + home.height && !yard; y++) {
    for (let x = home.x; x < home.x + home.width && !yard; x++) {
      const r = placeBuilding(rival, 'shipyard', x, y);
      if (r.ok) yard = rival.buildings.at(-1);
    }
  }
  assert.ok(yard, 'Werft gesetzt');
  delete yard.site;
  yard.connected = true;
  assert.equal(orderShips(rival, true), 0, 'ohne Kanonen kein Auftrag');
  Object.assign(rival.stock[home.id], { wood: 50, boards: 50, cannons: 4, gunpowder: 10, coal: 20 });
  assert.equal(orderShips(rival, true), 1, 'Auftrag mit Kanonen aus dem Vorrat');
  assert.equal(rival.stock[home.id].cannons, 0);
  run(game, data.transportById.warship.buildTime + 5);
  const warship = rival.transports.find((s) => s.guard);
  assert.ok(warship, 'gebaut');
  assert.ok(warship.cargo.gunpowder > 0, 'Pulver aus dem Vorrat');
  const [merchant] = rival.transports.filter((s) => !s.guard);
  const pirate = { id: game.nextId++, type: 'pirate_ship', name: 'Pirat', x: merchant.x + 8, y: merchant.y, path: [], cargo: {}, hull: 100, reload: 0, spawnedAt: game.time, targetId: null, retargetAt: 99999, seen: true };
  game.pirates.push(pirate);
  run(game, 60);
  assert.ok(!game.pirates.includes(pirate) || pirate.hull < 100, 'Pirat beschossen');
});

test('Verträge: Handelsvertrag ab Ansehen 60, Bündnis danach, Feindschaft schliesst den Handel', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const r = data.rivals.treaties;
  const home = islandsOf(rival)[0];
  game.coins = 10000;
  rival.reputation = 50;
  assert.equal(treatyStatus(game, rival, 'trade').ok, false, 'Ansehen zu tief');
  assert.equal(treatyStatus(game, rival, 'alliance').ok, false, 'Bündnis erst nach Handelsvertrag');
  Object.assign(game.stock[home.id], { fish: 200 });
  const before = rivalMarket(game, rival, home).sells.fish;
  rival.reputation = r.trade.minReputation;
  assert.ok(signTreaty(game, rival, 'trade').ok);
  assert.equal(game.coins, 10000 - r.trade.cost);
  rival.ai.market = null;
  assert.ok(rivalMarket(game, rival, home).sells.fish < before, 'bessere Preise');
  // Mit Vertrag keine Feindschaft, Handel auch bei tiefem Ansehen.
  rival.reputation = r.hostileBelow - 5;
  rival.ai.market = null;
  assert.equal(isHostile(game, rival), false);
  assert.equal(rivalMarket(game, rival, home).closed, false);
  rival.reputation = r.alliance.minReputation;
  assert.ok(signTreaty(game, rival, 'alliance').ok);
  assert.equal(treatyOf(rival), 'alliance');
  rival.reputation = r.alliance.keepAbove - 1;
  assert.equal(updateTreaty(game, rival)[0].kind, 'treatyEnded');
  assert.equal(treatyOf(rival), 'trade', 'Bündnis endet, Handelsvertrag bleibt');
  assert.ok(cancelTreaty(game, rival).ok);
  assert.equal(treatyOf(rival), null);
  rival.reputation = r.hostileBelow - 1;
  const news = updateTreaty(game, rival);
  assert.ok(news.some((n) => n.kind === 'hostile'));
  rival.ai.market = null;
  assert.ok(rivalMarket(game, rival, home).closed, 'Feindschaft: kein Handel');
  // Gespeichert.
  rival.treaty = 'trade';
  const copy = deserialize(JSON.parse(JSON.stringify(serialize(game))), data);
  assert.equal(treatyOf(copy.rivals[0]), 'trade');
});

test('Forschungsziele der Konkurrenten: Zeitalterwechsel, Aufstieg und Einrichtungen mit Vorstufen', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals.find((r) => !r.map || r.map === 'home') || game.rivals[0];
  const tier2 = data.tiers.find((t) => t.id === 'tier2');
  const house = rival.buildings.find((b) => b.tier) || { tier: 'tier2' };
  rival.buildings.push({ ...house, id: -1, tier: tier2.id });
  const goals = researchGoals(rival);
  assert.ok(goals.has('early_modern'), 'nächstes Zeitalter');
  assert.ok(goals.has('shipbuilding'), 'Vorstufe des Zeitalters');
  assert.ok(goals.has('medicine') && goals.has('schooling'), 'Arztpraxis und Schule der Bürger');
  assert.ok(!goals.has('brewing'), 'Nebensachen sind kein Ziel');
});

test('Notbremse: Kasse im Minus, Saldo negativ – der teuerste Betrieb mit Vorrat steht still, kommt später zurück', () => {
  const game = createGame('rivals', data);
  run(game, 600);
  const rival = game.rivals[0];
  const works = rival.buildings.filter((b) => !b.site && !b.paused && data.buildingById[b.type].upkeep && data.buildingById[b.type].production);
  assert.ok(works.length, 'hat Betriebe');
  for (const b of works) for (const g of Object.keys(data.buildingById[b.type].production.outputs)) rival.stock[b.territoryId][g] = 50;
  rival.coins = -500;
  // Ohne Steuern ist der Saldo sicher negativ.
  for (const b of rival.buildings) if (b.tier) b.residents = 0;
  rescue(rival);
  const paused = rival.buildings.filter((b) => b.paused && rival.ai.broke.includes(b.id));
  assert.equal(paused.length, 1);
  const top = Math.max(...works.map((b) => data.buildingById[b.type].upkeep));
  assert.equal(data.buildingById[paused[0].type].upkeep, top);
  rival.coins = 1000;
  rescue(rival);
  assert.ok(!paused[0].paused, 'zurück, sobald Geld da ist');
  assert.equal(rival.ai.broke.length, 0);
});

test('Konkurrenten bauen ein Lager aus, wenn Betriebe mit vollem Ausgangslager warten', async () => {
  const { upgradeStorage } = await import('../src/core/rivalAi.js');
  const game = createGame('rivals', data);
  run(game, 600);
  const rival = game.rivals[0];
  const t = islandsOf(rival)[0];
  rival.coins = 5000;
  let store = null;
  for (let y = t.y; y < t.y + t.height && !store; y++) {
    for (let x = t.x; x < t.x + t.width && !store; x++) {
      if (canPlace(rival, 'warehouse', x, y).ok) store = placeBuilding(rival, 'warehouse', x, y).building;
    }
  }
  assert.ok(store, 'Lager gesetzt');
  delete store.site;
  const works = rival.buildings.filter((b) => b.territoryId === t.id && data.buildingById[b.type].production).slice(0, 3);
  for (const b of works) b.status = 'outputFull';
  rival.coins = 5000;
  Object.assign(rival.stock[t.id], { boards: 50, bricks: 50, tools: 50 });
  assert.ok(upgradeStorage(rival));
  assert.equal(store.level, 1);
});

test('Konkurrenten: Startbonus und eigene Wirtschaftsfaktoren je Schwierigkeit', async () => {
  const { loadData } = await import('./helpers.js');
  const { createGame } = await import('../src/core/game.js');
  const { taxOf, upkeepOf } = await import('../src/core/money.js');
  const data = loadData({ rivals: true, economy: true, workers: true });
  const normal = createGame('bonus', data, 'normal');
  const hard = createGame('bonus', data, 'hard');
  const h = data.difficultyById.hard.rivals;
  const [rn, rh] = [normal.rivals[0], hard.rivals[0]];
  assert.equal(rh.coins, Math.round(rn.coins * h.startCoinsFactor));
  const stockOf = (r) => r.stock[r.discovered[0]].wood;
  assert.equal(stockOf(rh), Math.round(data.rivals.start.goods.wood * h.startGoodsFactor));
  // Steuern der festen Hafenleute: eigener Faktor der Konkurrenten, nicht der des Spielers.
  const harborOf = (r) => r.buildings.find((b) => data.buildingById[b.type].harbor);
  for (const g of [normal, hard]) simulate(g, 1);
  const base = taxOf(rn, harborOf(rn));
  assert.ok(base > 0);
  assert.ok(Math.abs(taxOf(rh, harborOf(rh)) - base * h.taxFactor) < 1e-9);
  assert.equal(typeof upkeepOf, 'function');
});

test('Konkurrent der Karibik startet erst nach der Forschung «Fahrt in die Karibik» (`startAfter`)', () => {
  const late = loadData({ rivals: true, rivalStart: true });
  const def = late.rivals.list.find((d) => d.startAfter);
  assert.ok(def, 'mindestens ein Konkurrent mit späterem Start');
  const game = createGame('rivals', late);
  assert.ok(!game.rivals.some((r) => r.id === def.id), 'zu Spielbeginn noch nicht da');
  assert.equal(game.rivals.length, late.rivals.list.length - 1);
  for (let t = 0; t < 30; t++) simulate(game, 1);
  assert.ok(!game.rivals.some((r) => r.id === def.id), 'ohne Forschung kein Start');
  game.researched.push(def.startAfter);
  const { rivals: news } = simulate(game, 1);
  const rival = game.rivals.find((r) => r.id === def.id);
  assert.ok(rival, 'nach der Forschung gestartet');
  assert.equal(islandsOf(rival)[0].map, def.map);
  assert.ok(news.some((n) => n.kind === 'started' && n.rival === rival), 'Meldung');
  assert.ok(rival.ai.nextSettle > game.time, 'Besiedlung zählt ab dem Start');
  // Spielstand: der spät gestartete Konkurrent bleibt erhalten
  const loaded = deserialize(JSON.parse(JSON.stringify(serialize(game))), late, game.world);
  assert.ok(loaded.rivals.some((r) => r.id === def.id));
});

test('Konkurrenten der Heimat besiedeln die Karibik erst, wenn der Spieler sie freigeschaltet hat (`colonies`)', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals.find((r) => r.map === 'home');
  const colony = data.rivals.colonies.caribbean;
  const home = islandsOf(rival)[0];
  Object.assign(rival.stock[home.id], { wood: 200, boards: 50, tools: 20, fish: 50 });
  rival.coins = 5000;
  rival.time = 99999; // Wartezeit vorbei
  assert.equal(colonyMaps(rival).length, 0, 'vor der Forschung des Spielers keine Kolonie');
  assert.equal(tryColony(rival), null);
  game.researched.push(colony.research);
  grantColonyResearch(rival);
  assert.ok(rival.researched.includes(colony.research), 'Forschung geschenkt');
  assert.ok(rival.unlocked.includes('hut'), 'Hütte frei');
  rival.ai.nextColony = 0;
  const target = tryColony(rival);
  assert.equal(target?.map, 'caribbean', 'Kolonie in der Karibik');
  const voyage = rival.ai.voyages.find((v) => v.settle === target.id);
  assert.ok(voyage, 'Fahrt unterwegs');
  assert.equal(tryColony(rival), null, 'nur eine Gründung zugleich');
  // Kolonien zählen nicht zur Höchstzahl der Heimat
  const before = islandsOf(rival).filter((t) => t.map === 'home').length;
  assert.equal(before, 1);
  // Ankunft: Hafen der Karibik auf der neuen Insel
  voyage.at = 0;
  delete voyage.shipId;
  for (let t = 0; t < 20; t++) simulate(game, 1);
  const own = islandsOf(rival).find((t) => t.id === target.id);
  assert.ok(own, 'Insel gegründet');
  assert.ok(rival.buildings.some((b) => b.territoryId === own.id && data.buildingById[b.type].harbor), 'Hafen gebaut');
});

test('Startwaren und Startgeld lassen sich je Konkurrent überschreiben (Casa Morena hat mehr)', () => {
  const game = createGame('rivals', data);
  const morena = game.rivals.find((r) => r.id === 'rival_morena');
  const def = data.rivals.list.find((d) => d.id === morena.id);
  const other = game.rivals.find((r) => !data.rivals.list.find((d) => d.id === r.id).start);
  assert.equal(morena.coins / other.coins, def.start.coins / data.rivals.start.coins, 'Schwierigkeitsfaktor gilt für beide');
  const stock = game.stock[islandsOf(morena)[0].id];
  for (const good of Object.keys(def.start.goods)) assert.ok(stock[good] > 0, good);
  assert.ok(stock.wood > game.stock[islandsOf(other)[0].id].wood);
  assert.ok(def.start.coins > data.rivals.start.coins);
});

test('Konkurrenten bauen Küstenkanonen am Hafen, wenn Piraten unterwegs sind und die Kasse reicht', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const home = islandsOf(rival)[0];
  rival.coins = 20000;
  rival.unlocked.push('coast_cannon');
  assert.equal(coastGunWanted(rival, home), null, 'ohne Piraten keine');
  assert.ok(!materials(rival, home).includes('cannons'), 'Kanonen sind dann kein Baumaterial');
  assert.deepEqual(ammoGoods(rival, home), []);
  game.unlocked.push(data.rules.pirates.fromBuilding);
  assert.equal(coastGunWanted(rival, home)?.id, 'coast_cannon');
  assert.ok(materials(rival, home).includes('cannons'));
  assert.deepEqual(ammoGoods(rival, home), ['gunpowder'], 'Pulver für die Hafenkanone');
  rival.unlocked.push('coast_battery');
  assert.equal(coastGunWanted(rival, home)?.id, 'coast_cannon', 'ohne Material das billigste');
  Object.assign(rival.stock[home.id], { cannons: 5, steel: 10, boards: 20 });
  assert.equal(coastGunWanted(rival, home)?.id, 'coast_battery', 'mit Material das stärkste');
  // Die Batterie steht im Meer vor der Insel, ohne Weg.
  const harbor = rival.buildings.find((b) => data.buildingById[b.type].harbor);
  const spot = findSpot(rival, home, data.buildingById.coast_battery, harbor);
  assert.ok(spot, 'Platz im Meer gefunden');
  assert.equal(rival.tileAt(spot.x, spot.y).terrain, 'sea');
  assert.deepEqual(spot.conn.path, []);
  assert.ok(canPlace(rival, 'coast_battery', spot.x, spot.y, spot.rotated).ok);
  rival.coins = 100;
  assert.equal(coastGunWanted(rival, home), null, 'zu wenig Geld');
});

test('Konkurrenten setzen Geschütze dorthin, wo Piraten ihre Schiffe angegriffen haben; in der Karibik ab Pflanzern', () => {
  const game = createGame('rivals', data);
  const rival = game.rivals[0];
  const home = islandsOf(rival)[0];
  const harbor = rival.buildings.find((b) => data.buildingById[b.type].harbor);
  assert.equal(gunSpot(rival, home), harbor, 'ohne Angriff an den Hafen');
  rival.ai.pirateSpots = [{ x: home.x - 3, y: home.y + 10, at: 0 }];
  assert.deepEqual(gunSpot(rival, home), { x: home.x - 3, y: home.y + 10, w: 1, h: 1 });
  rival.ai.pirateSpots = [{ x: home.x - 200, y: home.y, at: 0 }];
  assert.equal(gunSpot(rival, home), harbor, 'weit weg zählt nicht');
  const morena = game.rivals.find((r) => r.map === 'caribbean');
  const island = islandsOf(morena)[0];
  morena.coins = 20000;
  game.unlocked.push(data.rules.pirates.fromBuilding);
  assert.equal(coastGunWanted(morena, island), null, 'vor den Pflanzern nicht');
  morena.unlocked.push('coast_cannon_caribbean');
  assert.equal(coastGunWanted(morena, island)?.id, 'coast_cannon_caribbean');
});
