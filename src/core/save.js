// Spielstand speichern und laden. Die Karte wird nicht gespeichert, sondern aus dem Seed neu erzeugt.
import { createWorld } from './world.js';
import { attachBuilding, createState } from './game.js';
import { refresh } from './network.js';
import { fogFromString, fogToString } from './fog.js';

export const SAVE_VERSION = 9;

// Diese Felder eines Gebäudes gehören in den Spielstand; alles andere wird beim Laden neu berechnet.
const BUILDING_FIELDS = ['id', 'type', 'x', 'y', 'rotated', 'working', 'progress', 'status', 'paused', 'tier', 'residents', 'growTimer', 'satisfaction', 'order'];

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
    transports: structuredClone(game.transports),
    stock: structuredClone(game.stock),
    buildings: game.buildings.map((b) => structuredClone(pick(b, BUILDING_FIELDS))),
  };
}

// world kann für Tests mitgegeben werden; sonst wird sie aus dem Seed erzeugt.
export function deserialize(save, data, world = null) {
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
  game.available = [...save.available];
  game.discovered = [...save.discovered];
  fogFromString(game, save.fog);
  game.transports = structuredClone(save.transports);
  for (const [territoryId, goods] of Object.entries(save.stock)) Object.assign(game.stock[territoryId], goods);
  for (const saved of save.buildings) {
    if (!data.buildingById[saved.type]) throw new Error(`Unbekanntes Gebäude im Spielstand: ${saved.type}`);
    attachBuilding(game, structuredClone(saved));
  }
  refresh(game);
  return game;
}
