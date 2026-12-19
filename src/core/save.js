// Spielstand speichern und laden. Die Karte wird nicht gespeichert, sondern aus dem Seed neu erzeugt.
import { createWorld } from './world.js';
import { attachBuilding, createState } from './game.js';
import { refresh } from './network.js';
import { fogFromString, fogToString } from './fog.js';

export const SAVE_VERSION = 15;

// Diese Felder eines Gebäudes gehören in den Spielstand; alles andere wird beim Laden neu berechnet.
const BUILDING_FIELDS = ['id', 'type', 'x', 'y', 'rotated', 'working', 'progress', 'status', 'paused', 'tier', 'residents', 'growTimer', 'satisfaction', 'order', 'site', 'input', 'output', 'level'];

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

export function serialize(game) {
  return {
    version: SAVE_VERSION,
    seed: game.seed,
    time: game.time,
    coins: game.coins,
    nextId: game.nextId,
    unlocked: [...game.unlocked],
    era: game.era,
    difficulty: game.difficulty,
    rngState: game.rngState,
    nextEventAt: game.nextEventAt,
    events: structuredClone(game.events),
    researchPoints: game.researchPoints,
    researched: [...game.researched],
    available: [...game.available],
    discovered: [...game.discovered],
    fog: fogToString(game),
    fogCols: game.fog.cols,
    transports: structuredClone(game.transports),
    routes: structuredClone(game.routes),
    fleets: structuredClone(game.fleets),
    reserves: structuredClone(game.reserves),
    carts: structuredClone(game.carts),
    pirates: structuredClone(game.pirates),
    flotsam: structuredClone(game.flotsam),
    nextPirateAt: game.nextPirateAt,
    stock: structuredClone(game.stock),
    buildings: game.buildings.map((b) => structuredClone(pick(b, BUILDING_FIELDS))),
  };
}

// world kann für Tests mitgegeben werden; sonst wird sie aus dem Seed erzeugt.
export function deserialize(save, data, world = null) {
  if (save?.version === 9) save = migrateRoutes(save, data);
  if (save?.version === 10) save = { ...save, version: 11, reserves: {} };
  // 11 → 12: Logistik. Alle Gebäude gelten als fertig, Karren entstehen beim Lager neu.
  if (save?.version === 11) save = { ...save, version: 12, carts: [] };
  // 12 → 13: Das Rheintor liegt nicht mehr auf der Seekarte, Schiffe reisen über den Rand dorthin (transport.voyage/away).
  if (save?.version === 12) save = { ...save, version: 13 };
  // 13 → 14: Piraten, Treibgut und Rumpf (fehlender Rumpf = unbeschädigt).
  if (save?.version === 13) save = { ...save, version: 14, pirates: [], flotsam: [], nextPirateAt: null };
  // 14 → 15: weitere Seekarte (Karibik). Das Nebelraster deckt jetzt alle Karten ab (mehr Spalten),
  // Piraten werden je Seekarte geplant (nextPirateAt je Karte).
  if (save?.version === 14) {
    const cols = Math.ceil(data.region.world.width / data.rules.fogCell);
    const nextPirateAt = save.nextPirateAt == null ? {} : { [data.region.id]: save.nextPirateAt };
    save = { ...save, version: 15, fogCols: cols, nextPirateAt };
  }
  if (save?.version !== SAVE_VERSION) {
    throw new Error('Der Spielstand passt nicht zu dieser Spielversion');
  }
  const game = createState(world || createWorld(save.seed, data.region, data), data, save.difficulty);
  game.time = save.time;
  game.coins = save.coins;
  game.nextId = save.nextId;
  game.unlocked = [...save.unlocked];
  game.era = save.era;
  game.rngState = save.rngState;
  game.nextEventAt = save.nextEventAt;
  game.events = structuredClone(save.events);
  game.researchPoints = save.researchPoints;
  game.researched = [...save.researched];
  // Neue Gebäude zu einer schon erforschten Forschung (spätere Spielversion) gleich freischalten.
  for (const type of data.buildings) {
    if (type.unlock?.research && game.researched.includes(type.unlock.research) && !game.unlocked.includes(type.id)) game.unlocked.push(type.id);
  }
  game.available = [...save.available];
  game.discovered = [...save.discovered];
  fogFromString(game, save.fog, save.fogCols);
  game.transports = structuredClone(save.transports);
  game.routes = structuredClone(save.routes);
  game.fleets = structuredClone(save.fleets || []);
  game.reserves = structuredClone(save.reserves);
  game.carts = structuredClone(save.carts || []);
  game.pirates = structuredClone(save.pirates);
  game.flotsam = structuredClone(save.flotsam);
  game.nextPirateAt = { ...save.nextPirateAt };
  for (const [territoryId, goods] of Object.entries(save.stock)) Object.assign(game.stock[territoryId], goods);
  for (const saved of save.buildings) {
    if (!data.buildingById[saved.type]) throw new Error(`Unbekanntes Gebäude im Spielstand: ${saved.type}`);
    attachBuilding(game, structuredClone(saved));
  }
  refresh(game);
  return game;
}

// Version 9 → 10: Routen hingen am Schiff (transport.route), jetzt sind sie eigene Einträge; Schiffe bekommen Namen.
function migrateRoutes(save, data) {
  const next = structuredClone(save);
  next.version = 10;
  next.routes = [];
  const names = data.shipNames || ['Schiff'];
  next.transports.forEach((t, i) => {
    t.name ??= names[i % names.length] + (i >= names.length ? ` ${Math.floor(i / names.length) + 1}` : '');
    if (t.route) {
      const { stops, index, active, problem } = t.route;
      const route = { id: next.nextId++, name: `Route ${next.routes.length + 1}`, stops, active, problem: problem || null };
      next.routes.push(route);
      Object.assign(t, { routeId: route.id, routeIndex: index || 0 });
    }
    delete t.route;
  });
  return next;
}
