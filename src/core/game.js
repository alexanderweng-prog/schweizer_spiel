// Spielzustand, Bauen und Abreissen. Koordinaten sind Weltkacheln.
import { createWorld, homeTerritory, territoryById, tileAt } from './world.js';
import { efficiencyAt, refresh, tileKey } from './network.js';
import { sizeOf, tilesOf } from './footprint.js';
import { isUnlocked, lockedText } from './progress.js';
import { addTransport, shipsNear } from './transport.js';
import { initEvents } from './events.js';
import { initFog, revealTerritory, updateFog } from './fog.js';
import { countResources } from './fairness.js';
import { logisticsOn, refundSite, startSite } from './logistics.js';
import { initRivals } from './rivals.js';

export function createGame(seed, data, difficulty = data.mode.difficulty) {
  const game = startGame(createWorld(seed, data.region, data), data, difficulty);
  initRivals(game);
  return game;
}

// Leerer Spielzustand ohne Gebäude (Grundlage für Neustart und Laden).
export function createState(world, data, difficulty = data.mode.difficulty) {
  const game = {
    seed: world.seed,
    world,
    data,
    time: 0,
    coins: Math.round(data.mode.start.coins * (data.difficultyById[difficulty]?.startCoinsFactor ?? 1)),
    stock: {},
    buildings: [],
    nextId: 1,
    unlocked: [],
    era: data.eras[0].id,
    researchPoints: 0,
    researched: [],
    available: [],
    discovered: [],
    transports: [],
    routes: [],
    fleets: [], // Flotten: { id, name } (src/core/squadron.js)
    reserves: {},
    carts: [],
    pirates: [], // Piratenschiffe (src/core/pirates.js)
    flotsam: [], // Treibgut versenkter Schiffe (src/core/combat.js)
    battles: [], // Kämpfe auf Inseln (src/core/conquest.js)
    marketStock: {}, // Vorrat der Händler je Ware (src/core/market.js)
    nextPirateAt: {}, // je Seekarte: Zeitpunkt des nächsten Piraten
    shots: [], // Schüsse der letzten Augenblicke (nur Darstellung, nicht gespeichert)
    stats: { samples: [], next: 0 }, // Verlauf für das Statistikfenster (src/core/stats.js), nicht gespeichert
    occupancy: new Map(),
    tileAt: (x, y) => tileAt(world, x, y),
  };
  initEvents(game, difficulty);
  initFog(game);
  for (const t of world.territories) {
    game.stock[t.id] = Object.fromEntries(data.goods.map((g) => [g.id, 0]));
  }
  return game;
}

// Startet ein Spiel auf einer fertigen Welt (auch für Tests mit kleinen Handkarten).
export function startGame(world, data, difficulty = data.mode.difficulty) {
  const game = createState(world, data, difficulty);
  const home = homeTerritory(world);
  Object.assign(game.stock[home.id], data.mode.start.goods);
  const spot = findFreeSpot(game, data.mode.startBuilding, home.x + home.start.x, home.y + home.start.y);
  if (!spot) throw new Error('Kein Platz für das Startlager');
  addBuilding(game, data.mode.startBuilding, spot.x, spot.y, spot.rotated);
  game.discovered.push(home.id);
  revealTerritory(game, home);
  for (const typeId of data.mode.startTransports || []) addTransport(game, typeId, spot.x, spot.y);
  updateFog(game);
  refresh(game);
  return game;
}

export const buildingAt = (game, x, y) => game.occupancy.get(tileKey(x, y)) || null;

export function storageCapacity(game, territoryId) {
  return game.buildings
    .filter((b) => b.territoryId === territoryId && !b.site)
    .reduce((sum, b) => sum + storageOf(game, b), 0);
}

// Fehlende Mengen für Kosten wie { coins: 50, wood: 2 }. Waren kommen aus `goods`
// (Vorrat eines Gebiets oder Ladung eines Schiffs), Münzen aus der gemeinsamen Kasse.
export function missingFor(game, goods, cost) {
  const missing = {};
  for (const [id, amount] of Object.entries(cost)) {
    if (amount <= 0) continue; // nichts zu zahlen, auch nicht bei Schulden
    const have = id === 'coins' ? game.coins : goods[id] || 0;
    if (have < amount) missing[id] = amount - have;
  }
  return missing;
}

// Ausbaustufen (`levels` in data/buildings.json, z. B. beim Lager): b.level 0 = Grundstufe.
// Jede Stufe überschreibt `carts`, `storage` und `wellbeing` und kann ein Zeitalter verlangen (`era`); bezahlt wird aus dem Vorrat des Gebiets, sofort.
export const levelOf = (game, b) => (b.level ? game.data.buildingById[b.type].levels[b.level - 1] : null);
export const nextLevel = (game, b) => game.data.buildingById[b.type].levels?.[b.level || 0] || null;
export const cartsOf = (game, b) => levelOf(game, b)?.carts ?? game.data.buildingById[b.type].carts ?? 0;
export const storageOf = (game, b) => levelOf(game, b)?.storage ?? game.data.buildingById[b.type].storage ?? 0;
export const levelName = (game, b) => levelOf(game, b)?.name ?? game.data.buildingById[b.type].name;

export function levelStatus(game, b) {
  const next = nextLevel(game, b);
  if (!next) return { ok: false, reason: 'Höchste Ausbaustufe erreicht' };
  if (b.site) return { ok: false, reason: 'Noch im Bau' };
  const eraAt = (id) => game.data.eras.findIndex((e) => e.id === id);
  if (next.era && eraAt(game.era) < eraAt(next.era)) {
    return { ok: false, reason: `Braucht das Zeitalter «${game.data.eras[eraAt(next.era)].name}»`, next };
  }
  const missing = missingFor(game, game.stock[b.territoryId], next.cost);
  if (Object.keys(missing).length) return { ok: false, reason: `Es fehlen ${describeMissing(game, missing)}`, next };
  return { ok: true, next };
}

export function levelUp(game, b) {
  const status = levelStatus(game, b);
  if (!status.ok) return status;
  pay(game, game.stock[b.territoryId], status.next.cost);
  b.level = (b.level || 0) + 1;
  return { ok: true, level: status.next };
}

// Bezahlt Kosten; ein negativer Anteil erstattet (z. B. beim Abreissen).
export function pay(game, goods, cost, share = 1) {
  for (const [id, amount] of Object.entries(cost)) {
    const delta = Math.trunc(amount * share);
    if (id === 'coins') game.coins -= delta;
    else goods[id] = (goods[id] || 0) - delta;
  }
}

// Jede besiedelte Insel hat genau einen Hafen (Lager, Wohnraum, Anlegeplatz).
export const hasHarbor = (game, territoryId) =>
  game.buildings.some((b) => b.territoryId === territoryId && game.data.buildingById[b.type].harbor);

// Wo Schiffe anlegen: Häfen und Anlegestellen mit Wegverbindung (optional nur eines Gebiets).
// Gebäude nach Typ, je Gebäudeliste einmal je Spielzeit neu (Schiffe fragen das jeden Schritt, bei tausenden Gebäuden
// war das Durchsuchen aller Gebäude teuer). Gleiche Reihenfolge wie `game.buildings`. Wird im selben Schritt ein
// Gebäude ersetzt (Länge gleich), prüft `stillThere` über die Belegung, ob es noch steht.
const BY_TYPE = new WeakMap();
export function buildingsOfTypes(game, types) {
  let cache = BY_TYPE.get(game.buildings);
  if (!cache || cache.time !== game.time || cache.count !== game.buildings.length) {
    cache = { time: game.time, count: game.buildings.length, combos: new Map() };
    BY_TYPE.set(game.buildings, cache);
  }
  const key = types.join(',');
  if (!cache.combos.has(key)) {
    const wanted = new Set(types);
    cache.combos.set(key, game.buildings.filter((b) => wanted.has(b.type)));
  }
  return cache.combos.get(key).filter((b) => game.occupancy.get(tileKey(b.x, b.y)) === b);
}
const DOCK_TYPES = new WeakMap();
const dockTypes = (data) => {
  if (!DOCK_TYPES.has(data)) DOCK_TYPES.set(data, data.buildings.filter((t) => t.harbor || t.dock).map((t) => t.id));
  return DOCK_TYPES.get(data);
};

export function dockPoints(game, territoryId = null) {
  return buildingsOfTypes(game, dockTypes(game.data)).filter((b) => {
    if (territoryId && b.territoryId !== territoryId) return false;
    const type = game.data.buildingById[b.type];
    if (b.wrecked) return false; // im Krieg beschädigt: lädt nicht (src/core/siege.js)
    return type.harbor || (type.dock && b.connected && !b.site);
  });
}

// Rohstoffzählung je Gebiet (die Karte ändert sich nicht, daher einmal rechnen).
const resourceCounts = new WeakMap();
function resourcesOf(territory) {
  if (!resourceCounts.has(territory)) resourceCounts.set(territory, countResources(territory));
  return resourceCounts.get(territory);
}

// Auf welchen Karten ein Gebäude stehen darf (Feld `maps`; ohne Angabe nur auf der Seekarte).
export const onMap = (game, type, mapId) => (type.maps || [game.world.regionId || 'home']).includes(mapId || 'home');

// Warum ein Gebäude auf diesem Gebiet grundsätzlich nicht geht (für die Bauleiste), sonst null.
export function territoryBlock(game, type, territoryId) {
  const territory = game.world.territories.find((t) => t.id === territoryId);
  if (!onMap(game, type, territory.map)) return 'Nicht auf dieser Karte';
  if (type.harbor && hasHarbor(game, territoryId)) return 'Diese Insel hat schon einen Hafen';
  if (type.nearResource && !resourcesOf(territory)[type.nearResource.id]) {
    return `Kein ${game.data.resourceById[type.nearResource.id].name} auf ${territory.name}`;
  }
  return null;
}

// Woher kommt das Baumaterial? Auf besiedelten Inseln aus dem Vorrat, beim Gründen aus einem
// Schiff, das nahe der Baustelle liegt. Ergebnis: { goods } oder { reason }.
function materialSource(game, type, territory, area) {
  if (hasHarbor(game, territory.id)) return { goods: game.stock[territory.id] };
  if (!type.harbor) return { reason: 'Zuerst einen Hafen vom Schiff aus bauen' };
  const ships = shipsNear(game, area);
  if (!ships.length) return { reason: 'Ein Schiff muss in der Nähe liegen, um die Insel zu besiedeln' };
  const ship = ships.find((t) => !Object.keys(missingFor(game, t.cargo, type.cost)).length) || ships[0];
  return { goods: ship.cargo };
}

function describeMissing(game, missing) {
  return Object.entries(missing)
    .map(([id, n]) => `${Math.ceil(n)} ${id === 'coins' ? 'Münzen' : game.data.goodById[id].name}`)
    .join(', ');
}

// Prüft, ob gebaut werden darf. (x, y) ist die linke obere Ecke.
// free: Platzierung beim Spielaufbau (ohne Kosten und ohne Besiedlungsregel).
// debt: Münzen dürfen ins Minus gehen (nur die KI, für dringende Abwehr in src/core/rivalAi.js).
// Ergebnis: { ok, reason, efficiency, goods }.
export function canPlace(game, typeId, x, y, rotated = false, { free = false, debt = false } = {}) {
  const type = game.data.buildingById[typeId];
  if (!isUnlocked(game, type)) return { ok: false, reason: `${type.name}: ${lockedText(game, type)}` };
  const { w, h } = sizeOf(type, rotated);
  const tiles = tilesOf(x, y, w, h).map((t) => game.tileAt(t.x, t.y));
  if (tiles.some((tile) => !tile?.territory) || new Set(tiles.map((t) => t.territory)).size > 1) {
    return { ok: false, reason: type.offshore ? `${type.name} höchstens ${type.offshore} Felder vor einer Insel` : 'Nur auf Land möglich' };
  }
  const territory = tiles[0].territory;
  // Konkurrenten (src/core/rivals.js) bauen über ihre eigene Sicht mit `ownerId` auf ihren Inseln.
  if (territory.owner && territory.owner !== game.ownerId) return { ok: false, reason: `${territory.name}: gehört nicht dir` };
  if (!onMap(game, type, territory.map)) return { ok: false, reason: `${type.name} geht auf dieser Karte nicht` };
  if (!free && !game.discovered.includes(territory.id)) return { ok: false, reason: 'Diese Insel ist noch nicht entdeckt' };
  // `onResource`: zusätzlich erlaubt auf Kacheln mit diesem Vorkommen (z. B. Kartoffelfeld auf Weide am Hang).
  const wrong = tiles.find((tile) => !type.terrain.includes(tile.terrain) && !type.onResource?.includes(tile.resource));
  if (wrong) return { ok: false, reason: `${type.name} nicht auf ${game.data.terrainById[wrong.terrain].name} möglich` };
  if (type.touchesTerrain && !tiles.some((tile) => tile.terrain === type.touchesTerrain)) {
    return { ok: false, reason: `${type.name} muss an ${game.data.terrainById[type.touchesTerrain].name} liegen` };
  }
  // `coastRange`: höchstens so viele Kacheln vom Meer entfernt (Küstenkanone, Geschützbatterie).
  if (type.coastRange != null && !nearSea(game, x, y, w, h, type.coastRange)) {
    return { ok: false, reason: `${type.name} höchstens ${type.coastRange} Felder vom Meer entfernt` };
  }
  // `offshore`: im Meer, höchstens so viele Kacheln vom Land (Geschützbatterie); kein Schiff darf dort liegen.
  if (type.offshore != null) {
    if (!nearLand(game, x, y, w, h, type.offshore)) return { ok: false, reason: `${type.name} höchstens ${type.offshore} Felder vom Land entfernt` };
    if (game.transports.some((t) => Math.floor(t.x) >= x && Math.floor(t.x) < x + w && Math.floor(t.y) >= y && Math.floor(t.y) < y + h)) {
      return { ok: false, reason: 'Hier liegt ein Schiff' };
    }
    // Nicht direkt vor Hafen, Anlegestelle oder Werft, sonst kämen Schiffe nicht mehr hin.
    const gap = game.data.rules.offshoreGap ?? 2;
    const docks = (game.base || game).buildings.concat(...((game.base || game).rivals || []).map((r) => r.buildings));
    const blocking = docks.find((b) => {
      const t = game.data.buildingById[b.type];
      if (!(t.harbor || t.dock || t.shipyard)) return false;
      return x < b.x + b.w + gap && x + w + gap > b.x && y < b.y + b.h + gap && y + h + gap > b.y;
    });
    if (blocking) return { ok: false, reason: `Zu nahe an ${game.data.buildingById[blocking.type].name} (Schiffe müssen anlegen können)` };
  }
  if (tilesOf(x, y, w, h).some((t) => buildingAt(game, t.x, t.y))) return { ok: false, reason: 'Platz ist belegt' };
  if (type.harbor && hasHarbor(game, territory.id)) return { ok: false, reason: 'Pro Insel ist nur ein Hafen möglich' };
  const source = free ? { goods: {} } : materialSource(game, type, territory, { x, y, w, h });
  if (source.reason) return { ok: false, reason: source.reason };
  // Mit Logistik bringen Karren das Material zur Baustelle; sofort bezahlt werden nur die Münzen.
  const cost = immediateCost(game, type, territory.id, costAt(game, type, x, y, rotated));
  const missing = free ? {} : missingFor(game, source.goods, cost);
  if (debt) delete missing.coins;
  if (Object.keys(missing).length) return { ok: false, reason: `Es fehlen ${describeMissing(game, missing)}` };
  const efficiency = efficiencyAt(game, type, { x, y, w, h });
  if (efficiency === 0) return { ok: false, reason: 'Kein passender Rohstoff in Reichweite', efficiency };
  return { ok: true, efficiency, goods: source.goods };
}

// Baukosten an einer Stelle: Grundkosten plus Aufschlag je Kachel auf teurem Gelände (`terrainCost`, z. B. Wege im Gebirge).
export function costAt(game, type, x, y, rotated = false) {
  if (!type.terrainCost) return type.cost;
  const cost = { ...type.cost };
  const { w, h } = sizeOf(type, rotated);
  for (const t of tilesOf(x, y, w, h)) {
    const extra = type.terrainCost[game.tileAt(t.x, t.y)?.terrain];
    for (const [id, n] of Object.entries(extra || {})) cost[id] = (cost[id] || 0) + n;
  }
  return cost;
}

// Baustelle statt sofortigem Bau: mit Logistik, auf besiedelten Gebieten, nicht für Wege.
// Bauten im Meer (`offshore`) erreichen keine Karren: Material sofort aus dem Inselvorrat, sofort fertig.
const deliveredLater = (game, type, territoryId) => logisticsOn(game) && !type.road && !type.offshore && hasHarbor(game, territoryId);

// Was beim Setzen sofort bezahlt wird (bei Baustellen nur die Münzen).
export const immediateCost = (game, type, territoryId, cost = type.cost) =>
  deliveredLater(game, type, territoryId) ? { coins: cost.coins || 0 } : cost;

// Unbesiedelte, entdeckte eigene Gebiete in Anlegeweite eines Transportmittels.
export function settleTargets(game, transport) {
  const range = game.data.rules.dockRange;
  const px = transport.x - 0.5;
  const py = transport.y - 0.5;
  return game.world.territories.filter((t) => {
    if (t.owner || hasHarbor(game, t.id) || !game.discovered.includes(t.id)) return false;
    for (let y = Math.floor(py) - range; y <= py + range; y++) {
      for (let x = Math.floor(px) - range; x <= px + range; x++) {
        const tile = game.tileAt(x, y);
        if (tile?.territory === t && tile.terrain !== 'sea' && tile.terrain !== 'lake') return true;
      }
    }
    return false;
  });
}

// Baut einen Hafen auf dem nächsten passenden Platz neben dem Transportmittel.
// Gibt sonst den aussagekräftigsten Grund zurück (z. B. fehlende Ladung).
export function settleFrom(game, transport) {
  const typeId = game.data.buildings.find((b) => b.harbor).id;
  const range = game.data.rules.dockRange;
  const cx = Math.floor(transport.x);
  const cy = Math.floor(transport.y);
  if (transport.path.length) return { ok: false, reason: 'Das Schiff muss zuerst anhalten' };
  let reason = null;
  for (let d = 1; d <= range; d++) {
    for (let y = cy - d; y <= cy + d; y++) {
      for (let x = cx - d; x <= cx + d; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== d) continue;
        const check = canPlace(game, typeId, x, y);
        if (check.ok) return placeBuilding(game, typeId, x, y);
        if (/^Es fehlen|gehört nicht|nicht entdeckt/.test(check.reason)) reason ??= check.reason;
      }
    }
  }
  return { ok: false, reason: reason || 'Kein freier Bauplatz in Anlegeweite' };
}

// Sucht den nächsten freien Bauplatz um (cx, cy), ohne Kosten zu prüfen.
export function findFreeSpot(game, typeId, cx, cy, maxDistance = 8) {
  for (let d = 0; d <= maxDistance; d++) {
    for (let y = cy - d; y <= cy + d; y++) {
      for (let x = cx - d; x <= cx + d; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== d) continue;
        for (const rotated of [false, true]) {
          if (canPlace(game, typeId, x, y, rotated, { free: true }).ok) return { x, y, rotated };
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

export function addBuilding(game, typeId, x, y, rotated = false) {
  const type = game.data.buildingById[typeId];
  const building = { id: game.nextId++, type: typeId, x, y, connected: false, efficiency: 1 };
  if (rotated) building.rotated = true;
  if (type.production) Object.assign(building, { working: false, progress: 0, status: 'idle' });
  if (type.residents) building.residents = type.residents.count;
  if (type.tier) {
    const tier = game.data.tierById[type.tier];
    Object.assign(building, { tier: tier.id, residents: tier.baseResidents, growTimer: 0, satisfaction: {} });
  }
  return attachBuilding(game, building);
}

// Ein Tor (Gebiet mit `gate`) führt in ein Tal einer anderen Karte. Wird das Tor entdeckt, ist auch das Tal
// entdeckt: Es bekommt einen Handelsposten am Eingang und die Startwaren des Tors. Gibt das Tal zurück.
export function openGate(game, gate) {
  const valley = territoryById(game.world, gate.gate.territory);
  if (!valley || game.discovered.includes(valley.id)) return null;
  game.discovered.push(valley.id);
  const post = game.data.buildings.find((b) => b.harbor && onMap(game, b, valley.map));
  const spot = findFreeSpot(game, post.id, valley.x + valley.start.x, valley.y + valley.start.y, 12);
  if (spot) addBuilding(game, post.id, spot.x, spot.y, spot.rotated);
  for (const [good, n] of Object.entries(gate.gate.startGoods || {})) game.stock[valley.id][good] += n;
  refresh(game);
  return valley;
}

export function placeBuilding(game, typeId, x, y, rotated = false, { debt = false } = {}) {
  const check = canPlace(game, typeId, x, y, rotated, { debt });
  if (!check.ok) return check;
  const type = game.data.buildingById[typeId];
  const later = deliveredLater(game, type, game.tileAt(x, y).territory.id);
  const cost = costAt(game, type, x, y, rotated);
  const building = addBuilding(game, typeId, x, y, rotated);
  if (later) {
    startSite(game, building);
    pay(game, check.goods, { coins: cost.coins || 0 });
  } else pay(game, check.goods, cost);
  refresh(game, type.road ? building.territoryId : false);
  return { ok: true, building };
}

export function demolish(game, x, y) {
  const building = buildingAt(game, x, y);
  if (!building) return { ok: false, reason: 'Hier steht nichts' };
  if (!game.buildings.includes(building)) return { ok: false, reason: 'Das Gebäude gehört nicht dir' };
  const type = game.data.buildingById[building.type];
  if (type.harbor) return { ok: false, reason: 'Der Hafen kann nicht abgerissen werden' };
  removeBuilding(game, building);
  const cost = costAt(game, type, building.x, building.y, building.rotated);
  if (building.site) {
    // Baustelle abbrechen: Münzen und geliefertes Material zurück
    refundSite(game, building);
    game.coins += cost.coins || 0;
  } else {
    // Anteil der Bau- und Ausbaukosten zurück; Waren im Ein- und Ausgangslager gehen in den Vorrat.
    const stock = game.stock[building.territoryId];
    const share = -game.data.rules.refundShare;
    pay(game, stock, cost, share);
    for (const level of (type.levels || []).slice(0, building.level || 0)) pay(game, stock, level.cost, share);
    for (const buffer of [building.input, building.output]) {
      for (const [good, n] of Object.entries(buffer || {})) stock[good] = (stock[good] || 0) + Math.floor(n);
    }
  }
  // Werft: der laufende Bau ist bezahlt und geht ganz zurück (die Warteliste ist noch nicht bezahlt).
  if (building.order) pay(game, game.stock[building.territoryId], game.data.transportById[building.order.type].cost, -1);
  return { ok: true };
}

// Entfernt ein Gebäude ohne Rückerstattung (auch bei Zerstörung durch Ereignisse).
export function removeBuilding(game, building) {
  game.buildings = game.buildings.filter((b) => b !== building);
  for (const t of tilesOf(building.x, building.y, building.w, building.h)) game.occupancy.delete(tileKey(t.x, t.y));
  refresh(game, game.data.buildingById[building.type].road ? building.territoryId : false);
}

// Betriebe stilllegen: keine Produktion, reduzierter Unterhalt. Laufende Arbeit bleibt erhalten.
export function setPaused(game, building, paused) {
  const type = game.data.buildingById[building.type];
  if (!type.production && !type.shipyard) return { ok: false, reason: 'Nur Betriebe lassen sich stilllegen' };
  building.paused = paused;
  building.status = paused ? 'paused' : 'idle';
  return { ok: true };
}

// Anzahl eigener Gebäude eines Typs auf einem Gebiet: { built, sites } (fertig, im Bau). Für die Bauleiste.
export function buildingCount(game, typeId, territoryId) {
  let built = 0;
  let sites = 0;
  for (const b of game.buildings) {
    if (b.type !== typeId || b.territoryId !== territoryId) continue;
    if (b.site) sites++;
    else built++;
  }
  return { built, sites };
}

// Liegt Wasser (bzw. Land) höchstens `range` Kacheln neben dem Rechteck (auch schräg)?
function nearTerrain(game, x, y, w, h, range, water) {
  for (let ty = y - range; ty < y + h + range; ty++) {
    for (let tx = x - range; tx < x + w + range; tx++) {
      const tile = game.tileAt(tx, ty);
      if (tile && !!game.data.terrainById[tile.terrain]?.water === water) return true;
    }
  }
  return false;
}
export const nearSea = (game, x, y, w, h, range) => nearTerrain(game, x, y, w, h, range, true);
export const nearLand = (game, x, y, w, h, range) => nearTerrain(game, x, y, w, h, range, false);
