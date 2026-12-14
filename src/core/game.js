// Spielzustand, Bauen und Abreissen. Koordinaten sind Weltkacheln.
import { createWorld, tileAt } from './world.js';
import { efficiencyAt, refresh, tileKey } from './network.js';

const REFUND_SHARE = 0.5;

export function createGame(seed, data) {
  return startGame(createWorld(seed, data.region, data), data);
}

// Leerer Spielzustand ohne Gebäude (Grundlage für Neustart und Laden).
export function createState(world, data) {
  const game = {
    seed: world.seed,
    world,
    data,
    time: 0,
    coins: data.mode.start.coins,
    stock: {},
    buildings: [],
    nextId: 1,
    occupancy: new Map(),
    tileAt: (x, y) => tileAt(world, x, y),
  };
  for (const t of world.territories) {
    game.stock[t.id] = Object.fromEntries(data.goods.map((g) => [g.id, 0]));
  }
  return game;
}

// Startet ein Spiel auf einer fertigen Welt (auch für Tests mit kleinen Handkarten).
export function startGame(world, data) {
  const game = createState(world, data);
  const home = world.territories[0];
  Object.assign(game.stock[home.id], data.mode.start.goods);
  addBuilding(game, data.mode.startBuilding, home.x + home.start.x, home.y + home.start.y);
  refresh(game);
  return game;
}

export const buildingAt = (game, x, y) => game.occupancy.get(tileKey(x, y)) || null;

export function storageCapacity(game, territoryId) {
  return game.buildings
    .filter((b) => b.territoryId === territoryId)
    .reduce((sum, b) => sum + (game.data.buildingById[b.type].storage || 0), 0);
}

// Fehlende Mengen für Kosten wie { coins: 50, wood: 2 }. Leeres Objekt = bezahlbar.
export function missingFor(game, territoryId, cost) {
  const missing = {};
  for (const [id, amount] of Object.entries(cost)) {
    const have = id === 'coins' ? game.coins : game.stock[territoryId][id];
    if (have < amount) missing[id] = amount - have;
  }
  return missing;
}

export function pay(game, territoryId, cost, share = 1) {
  for (const [id, amount] of Object.entries(cost)) {
    const delta = Math.trunc(amount * share);
    if (id === 'coins') game.coins -= delta;
    else game.stock[territoryId][id] -= delta;
  }
}

function describeMissing(game, missing) {
  return Object.entries(missing)
    .map(([id, n]) => `${Math.ceil(n)} ${id === 'coins' ? 'Münzen' : game.data.goodById[id].name}`)
    .join(', ');
}

// Prüft, ob gebaut werden darf. Ergebnis: { ok, reason, efficiency }.
export function canPlace(game, typeId, x, y) {
  const type = game.data.buildingById[typeId];
  const tile = game.tileAt(x, y);
  if (!tile?.territory) return { ok: false, reason: 'Nur auf Land möglich' };
  if (!type.terrain.includes(tile.terrain)) {
    return { ok: false, reason: `${type.name} nicht auf ${game.data.terrainById[tile.terrain].name} möglich` };
  }
  if (buildingAt(game, x, y)) return { ok: false, reason: 'Platz ist belegt' };
  const missing = missingFor(game, tile.territory.id, type.cost);
  if (Object.keys(missing).length) return { ok: false, reason: `Es fehlen ${describeMissing(game, missing)}` };
  const efficiency = efficiencyAt(game, type, x, y);
  if (efficiency === 0) return { ok: false, reason: 'Kein passender Rohstoff in Reichweite', efficiency };
  return { ok: true, efficiency };
}

function addBuilding(game, typeId, x, y) {
  const type = game.data.buildingById[typeId];
  const building = {
    id: game.nextId++,
    type: typeId,
    x,
    y,
    territoryId: game.tileAt(x, y).territory.id,
    connected: false,
    efficiency: 1,
  };
  if (type.production) Object.assign(building, { working: false, progress: 0, status: 'idle' });
  if (type.tier) {
    const tier = game.data.tierById[type.tier];
    Object.assign(building, { tier: tier.id, residents: tier.baseResidents, growTimer: 0, satisfaction: {} });
  }
  game.buildings.push(building);
  game.occupancy.set(tileKey(x, y), building);
  return building;
}

export function placeBuilding(game, typeId, x, y) {
  const check = canPlace(game, typeId, x, y);
  if (!check.ok) return check;
  const building = addBuilding(game, typeId, x, y);
  pay(game, building.territoryId, game.data.buildingById[typeId].cost);
  refresh(game);
  return { ok: true, building };
}

export function demolish(game, x, y) {
  const building = buildingAt(game, x, y);
  if (!building) return { ok: false, reason: 'Hier steht nichts' };
  const type = game.data.buildingById[building.type];
  if (type.warehouse) {
    const warehouses = game.buildings.filter(
      (b) => b.territoryId === building.territoryId && game.data.buildingById[b.type].warehouse,
    );
    if (warehouses.length === 1) return { ok: false, reason: 'Das letzte Lager kann nicht abgerissen werden' };
  }
  game.buildings = game.buildings.filter((b) => b !== building);
  game.occupancy.delete(tileKey(x, y));
  pay(game, building.territoryId, type.cost, -REFUND_SHARE);
  refresh(game);
  return { ok: true };
}
