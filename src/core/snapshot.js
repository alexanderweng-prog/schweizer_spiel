// Abbild des Spielzustands für die Oberfläche, wenn die Simulation in einem Web Worker läuft (src/sim/).
// Die Welt und die Daten gehen nicht mit: Die Oberfläche erzeugt die Welt selbst aus dem Seed. Ebenso bleiben
// Zwischenspeicher weg. Was sich an der Welt ändert (Besitzer der Gebiete), geht als eigene Liste mit.
// Alles wird in einer einzigen Nachricht verschickt, so bleiben Verweise erhalten (Meldung → Schiff).
// Die Belegung (Kachel → Gebäude) geht nicht mit, sie entsteht aus den Gebäuden neu: Bei grossen Spielständen
// war sie drei Viertel der Kopierzeit (29 von 38 ms je Abbild).

import { tileKey } from './network.js';

const SKIP_GAME = new Set(['world', 'data', 'tileAt', 'rivals', 'pathCache', 'occupancy']);
const SKIP_RIVAL = new Set(['base', 'pathCache']);

const ownFields = (obj, skip) => {
  const out = {};
  for (const key of Object.keys(obj)) if (!skip.has(key)) out[key] = obj[key];
  return out;
};

export function takeSnapshot(game) {
  return {
    game: ownFields(game, SKIP_GAME),
    rivals: game.rivals ? game.rivals.map((r) => ownFields(r, SKIP_RIVAL)) : undefined,
    owners: game.world.territories.map((t) => t.owner),
  };
}

// Baut aus dem (kopierten) Abbild wieder ein Spiel: Welt und Daten kommen vom eigenen Spiel `base`.
// Konkurrenten werden wieder Sichten auf das Spiel (wie in makeRival, src/core/rivals.js).
export function applySnapshot(base, snap) {
  const game = Object.assign(snap.game, { world: base.world, data: base.data, tileAt: base.tileAt, occupancy: new Map() });
  for (const b of [game.buildings, ...(snap.rivals || []).map((r) => r.buildings)].flat()) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) game.occupancy.set(tileKey(x, y), b);
  }
  base.world.territories.forEach((t, i) => {
    t.owner = snap.owners[i];
  });
  if (snap.rivals) {
    game.rivals = snap.rivals.map((rival) => {
      Object.setPrototypeOf(rival, game);
      Object.defineProperty(rival, 'nextId', { get: () => game.nextId, set: (v) => (game.nextId = v), enumerable: false, configurable: true });
      rival.base = game;
      return rival;
    });
  }
  return game;
}

// ---- Meldungen der Simulation ------------------------------------------------------------------
// simulate() gibt Listen von Meldungen zurück; über mehrere Schritte werden sie aneinandergehängt.

const REPORT_LISTS = ['available', 'unlocked', 'discovered', 'built', 'events', 'arrived', 'naval', 'rivals'];

export const emptyReports = () => Object.fromEntries(REPORT_LISTS.map((k) => [k, []]));

export function mergeReports(into, reports) {
  for (const key of REPORT_LISTS) if (reports[key]?.length) into[key].push(...reports[key]);
  return into;
}

// Gebiete (mit allen Kacheln) und Konkurrenten (Sichten auf das ganze Spiel) nicht kopieren, sondern als Kennung
// schicken; nur die oberste Ebene der Meldungen. Ein ausgeschiedener Konkurrent behält Name und Farbe für die Meldung.
const TERRITORY = '$territory';
const RIVAL = '$rival';

export function encodeReports(reports, world) {
  const territories = new Set(world.territories);
  const encode = (v) => {
    if (territories.has(v)) return { [TERRITORY]: v.id };
    if (v && typeof v === 'object' && v.isRival) return { [RIVAL]: v.id, name: v.name, color: v.color };
    return v;
  };
  const out = {};
  for (const [key, list] of Object.entries(reports)) {
    out[key] = list.map((item) => {
      if (!item || typeof item !== 'object' || territories.has(item) || item.isRival) return encode(item);
      const copy = { ...item };
      for (const [k, v] of Object.entries(copy)) copy[k] = encode(v);
      return copy;
    });
  }
  return out;
}

// `game`: das aus dem Abbild gebaute Spiel derselben Nachricht.
export function decodeReports(reports, game) {
  const decode = (v) => {
    if (!v || typeof v !== 'object') return v;
    if (TERRITORY in v) return game.world.territories.find((t) => t.id === v[TERRITORY]);
    if (RIVAL in v) return (game.rivals || []).find((r) => r.id === v[RIVAL]) || { id: v[RIVAL], name: v.name, color: v.color, isRival: true };
    return v;
  };
  const out = {};
  for (const [key, list] of Object.entries(reports)) {
    out[key] = list.map((item) => {
      if (!item || typeof item !== 'object' || TERRITORY in item || RIVAL in item) return decode(item);
      for (const [k, v] of Object.entries(item)) item[k] = decode(v);
      return item;
    });
  }
  return out;
}
