// Spielstand speichern und laden. Die Karte wird nicht gespeichert, sondern aus dem Seed neu erzeugt.
import { createWorld } from './world.js';
import { attachBuilding, createState } from './game.js';
import { refresh } from './network.js';
import { fogFromString, fogToString } from './fog.js';
import { restoreRivals, serializeRivals } from './rivals.js';

export const SAVE_VERSION = 17;

// Diese Felder eines Gebäudes gehören in den Spielstand; alles andere wird beim Laden neu berechnet.
export const BUILDING_FIELDS = ['id', 'type', 'x', 'y', 'rotated', 'working', 'progress', 'status', 'paused', 'tier', 'residents', 'growTimer', 'satisfaction', 'order', 'queue', 'site', 'input', 'output', 'level', 'immune', 'damage', 'hitAt', 'wrecked'];

export const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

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
    battles: structuredClone(game.battles || []),
    lost: !!game.lost,
    marketStock: structuredClone(game.marketStock || {}),
    nextPirateAt: game.nextPirateAt,
    stock: structuredClone(game.stock),
    buildings: game.buildings.map((b) => structuredClone(pick(b, BUILDING_FIELDS))),
    rivals: serializeRivals(game),
  };
}

// world kann für Tests mitgegeben werden; sonst wird sie aus dem Seed erzeugt.
export function deserialize(save, data, world = null) {
  // Version 16: doppelt so grosse Karten, Inseln liegen je Spiel anders. Ältere Spielstände passen nicht mehr
  // zur Karte (Gebäude, Schiffe und Nebel stünden an falschen Stellen) und werden nicht übernommen.
  if (save?.version < SAVE_VERSION) throw new Error('Der Spielstand stammt von den alten, kleineren Karten. Bitte ein neues Spiel beginnen');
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
  game.battles = structuredClone(save.battles || []);
  if (save.lost) game.lost = true;
  game.marketStock = structuredClone(save.marketStock || {});
  game.nextPirateAt = { ...save.nextPirateAt };
  for (const [territoryId, goods] of Object.entries(save.stock)) Object.assign(game.stock[territoryId], goods);
  for (const saved of save.buildings) {
    if (!data.buildingById[saved.type]) throw new Error(`Unbekanntes Gebäude im Spielstand: ${saved.type}`);
    attachBuilding(game, structuredClone(saved));
  }
  refresh(game);
  // Konkurrenten; Spielstände ohne sie bekommen sie beim Laden neu (sie beginnen dann jetzt).
  restoreRivals(game, save.rivals);
  return game;
}
