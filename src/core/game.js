// Spielzustand, Bauen und Abreissen. Koordinaten sind Weltkacheln.
import { createWorld, homeTerritory, tileAt } from './world.js';
import { efficiencyAt, refresh, tileKey } from './network.js';
import { sizeOf, tilesOf } from './footprint.js';
import { isUnlocked } from './progress.js';
import { addTransport } from './transport.js';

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
    unlocked: [],
    discovered: [],
    transports: [],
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
  const home = homeTerritory(world);
  Object.assign(game.stock[home.id], data.mode.start.goods);
  const spot = findFreeSpot(game, data.mode.startBuilding, home.x + home.start.x, home.y + home.start.y);
  if (!spot) throw new Error('Kein Platz für das Startlager');
  addBuilding(game, data.mode.startBuilding, spot.x, spot.y, spot.rotated);
  game.discovered.push(home.id);
  for (const typeId of data.mode.startTransports || []) addTransport(game, typeId, spot.x, spot.y);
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

// Prüft, ob gebaut werden darf. (x, y) ist die linke obere Ecke.
// Ergebnis: { ok, reason, efficiency }.
export function canPlace(game, typeId, x, y, rotated = false, { ignoreCost = false } = {}) {
  const type = game.data.buildingById[typeId];
  if (!isUnlocked(game, type)) return { ok: false, reason: `${type.name}: freigeschaltet ab ${type.unlock.residents} Einwohnern` };
  const { w, h } = sizeOf(type, rotated);
  const tiles = tilesOf(x, y, w, h).map((t) => game.tileAt(t.x, t.y));
  if (tiles.some((tile) => !tile?.territory) || new Set(tiles.map((t) => t.territory)).size > 1) {
    return { ok: false, reason: 'Nur auf Land möglich' };
  }
  const wrong = tiles.find((tile) => !type.terrain.includes(tile.terrain));
  if (wrong) return { ok: false, reason: `${type.name} nicht auf ${game.data.terrainById[wrong.terrain].name} möglich` };
  if (type.touchesTerrain && !tiles.some((tile) => tile.terrain === type.touchesTerrain)) {
    return { ok: false, reason: `${type.name} muss an ${game.data.terrainById[type.touchesTerrain].name} liegen` };
  }
  if (tilesOf(x, y, w, h).some((t) => buildingAt(game, t.x, t.y))) return { ok: false, reason: 'Platz ist belegt' };
  const missing = ignoreCost ? {} : missingFor(game, tiles[0].territory.id, type.cost);
  if (Object.keys(missing).length) return { ok: false, reason: `Es fehlen ${describeMissing(game, missing)}` };
  const efficiency = efficiencyAt(game, type, { x, y, w, h });
  if (efficiency === 0) return { ok: false, reason: 'Kein passender Rohstoff in Reichweite', efficiency };
  return { ok: true, efficiency };
}

// Sucht den nächsten freien Bauplatz um (cx, cy), ohne Kosten zu prüfen.
export function findFreeSpot(game, typeId, cx, cy, maxDistance = 8) {
  for (let d = 0; d <= maxDistance; d++) {
    for (let y = cy - d; y <= cy + d; y++) {
      for (let x = cx - d; x <= cx + d; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== d) continue;
        for (const rotated of [false, true]) {
          if (canPlace(game, typeId, x, y, rotated, { ignoreCost: true }).ok) return { x, y, rotated };
        }
      }
    }
  }
  return null;
}

// Trägt ein Gebäude in die Belegung ein und ergänzt abgeleitete Werte (auch beim Laden).
export function attachBuilding(game, building) {
  const { w, h } = sizeOf(game.data.buildingById[building.type], building.rotated);
  Object.assign(building, { w, h, territoryId: game.tileAt(building.x, building.y).territory.id });
  game.buildings.push(building);
  for (const t of tilesOf(building.x, building.y, w, h)) game.occupancy.set(tileKey(t.x, t.y), building);
  return building;
}

function addBuilding(game, typeId, x, y, rotated = false) {
  const type = game.data.buildingById[typeId];
  const building = { id: game.nextId++, type: typeId, x, y, connected: false, efficiency: 1 };
  if (rotated) building.rotated = true;
  if (type.production) Object.assign(building, { working: false, progress: 0, status: 'idle' });
  if (type.tier) {
    const tier = game.data.tierById[type.tier];
    Object.assign(building, { tier: tier.id, residents: tier.baseResidents, growTimer: 0, satisfaction: {} });
  }
  return attachBuilding(game, building);
}

export function placeBuilding(game, typeId, x, y, rotated = false) {
  const check = canPlace(game, typeId, x, y, rotated);
  if (!check.ok) return check;
  const building = addBuilding(game, typeId, x, y, rotated);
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
  for (const t of tilesOf(building.x, building.y, building.w, building.h)) game.occupancy.delete(tileKey(t.x, t.y));
  pay(game, building.territoryId, type.cost, -game.data.rules.refundShare);
  refresh(game);
  return { ok: true };
}

// Betriebe stilllegen: keine Produktion, reduzierter Unterhalt. Laufende Arbeit bleibt erhalten.
export function setPaused(game, building, paused) {
  if (!game.data.buildingById[building.type].production) return { ok: false, reason: 'Nur Betriebe lassen sich stilllegen' };
  building.paused = paused;
  building.status = paused ? 'paused' : 'idle';
  return { ok: true };
}
