// Arbeitskräfte: Die Bewohner einer Stufe arbeiten in den Betrieben ihrer Insel.
// Betriebe brauchen `workers: { tier, count }`. Fehlen Leute, arbeiten alle Betriebe,
// die diese Stufe brauchen, im selben Verhältnis langsamer (wie in Anno).
import { houseFactor } from './events.js';

const needsWorkers = (game, b) => {
  const type = game.data.buildingById[b.type];
  return type.workers && b.connected && !b.paused && !b.site ? type.workers : null;
};

// Fähren: Hat ein Gebiet einen fertigen, verbundenen Fähranleger (`ferry` in data/buildings.json),
// bildet es mit allen anderen solchen Gebieten derselben Karte einen Verbund mit gemeinsamen Arbeitskräften.
// Gebiete mit Fähre, einmal je Schritt und Gebäudeliste (vorher suchte jede Abfrage alle Gebäude ab).
const FERRIES = new WeakMap();
function ferryTerritories(game) {
  let cache = FERRIES.get(game.buildings);
  if (!cache || cache.time !== game.time || cache.count !== game.buildings.length) {
    const ids = new Set();
    for (const b of game.buildings) if (b.connected && !b.site && game.data.buildingById[b.type].ferry) ids.add(b.territoryId);
    cache = { time: game.time, count: game.buildings.length, ids };
    FERRIES.set(game.buildings, cache);
  }
  return cache.ids;
}
const hasFerry = (game, territoryId) => ferryTerritories(game).has(territoryId);

// Gebiete, deren Arbeitskräfte zusammengezählt werden (ohne Fähre nur das Gebiet selbst).
export function ferryGroup(game, territoryId) {
  if (!hasFerry(game, territoryId)) return [territoryId];
  const mapOf = (id) => game.world.territories.find((t) => t.id === id)?.map;
  const map = mapOf(territoryId);
  return [...ferryTerritories(game)].filter((id) => mapOf(id) === map);
}

// Die anderen Gebiete im Fährverbund (leer ohne Fähre).
export const ferryPartners = (game, territoryId) =>
  ferryGroup(game, territoryId)
    .filter((id) => id !== territoryId)
    .map((id) => game.world.territories.find((t) => t.id === id));

// Auf einer Karte mit eigener Stufenkette steht deren Stufe für die Heimatstufe, die sie ersetzt
// (`replaces` in data/tiers.json): In der Karibik arbeiten Tagelöhner statt Bauern, auch im Holzfäller,
// und die festen Leute des Hafens sind dort Tagelöhner.
export const tierOnMap = (data, tierId, mapId) =>
  (mapId && data.tiers.find((t) => t.map === mapId && t.replaces === tierId)?.id) || tierId;

// Karte je Gebiet einmal je Welt nachschlagen (wird für jedes Gebäude gebraucht).
const MAP_OF = new WeakMap();
const mapOfTerritory = (world, territoryId) => {
  let m = MAP_OF.get(world);
  if (!m || m.size !== world.territories.length) MAP_OF.set(world, (m = new Map(world.territories.map((t) => [t.id, t.map]))));
  return m.get(territoryId);
};
export const localTier = (game, tierId, territoryId) => tierOnMap(game.data, tierId, mapOfTerritory(game.world, territoryId));

// { [stufe]: { available, needed } } für ein Gebiet (bzw. seinen Fährverbund). Nur verbundene Häuser stellen Leute.
export function workforceOf(game, territoryId) {
  const group = new Set(ferryGroup(game, territoryId));
  const result = {};
  const entry = (tier) => (result[tier] ??= { available: 0, needed: 0 });
  for (const b of game.buildings) {
    if (!group.has(b.territoryId) || b.site) continue;
    const fixed = game.data.buildingById[b.type].residents; // z. B. Bewohner im Hafen
    if (b.tier && b.connected) entry(b.tier).available += b.residents * houseFactor(game, b, 'workersFactor');
    else if (fixed && b.connected) entry(localTier(game, fixed.tier, b.territoryId)).available += b.residents;
    const workers = needsWorkers(game, b);
    if (workers) entry(localTier(game, workers.tier, b.territoryId)).needed += workers.count;
  }
  if (game.data.rules.workersHelpDown !== false) helpDown(game.data, result);
  // Ersetzte Heimatstufe zeigt auf dieselbe Zahl, damit `workforce[type.workers.tier]` überall stimmt.
  for (const t of game.data.tiers) if (t.replaces && result[t.id]) result[t.replaces] ??= result[t.id];
  return result;
}

// Stufenketten in Aufstiegsreihenfolge (Heimat: Bauern → … → Ingenieure; Karibik: Tagelöhner → …).
function chainsOf(data) {
  const targets = new Set(data.tiers.map((t) => t.upgrade?.to).filter(Boolean));
  return data.tiers.filter((t) => !targets.has(t.id)).map((start) => {
    const chain = [];
    for (let t = start; t && !chain.includes(t.id); t = data.tierById[t.upgrade?.to]) chain.push(t.id);
    return chain;
  });
}

// Höhere Stufen helfen aus (Entscheid Nutzer 29.12.2026): Fehlen einer Stufe Arbeitskräfte, füllen freie Leute
// der nächsthöheren Stufen derselben Kette die Lücke. `helped` = erhalten, `lent` = abgegeben (nur zur Anzeige);
// `available` ist danach die tatsächlich verfügbare Zahl.
function helpDown(data, result) {
  for (const chain of chainsOf(data)) {
    chain.forEach((id, i) => {
      const low = result[id];
      if (!low) return;
      for (const upper of chain.slice(i + 1)) {
        const short = low.needed - low.available;
        if (short <= 0) break;
        const high = result[upper];
        const spare = high ? high.available - high.needed : 0;
        if (spare <= 0) continue;
        const k = Math.min(short, spare);
        low.available += k;
        low.helped = (low.helped || 0) + k;
        high.available -= k;
        high.lent = (high.lent || 0) + k;
      }
    });
  }
}

// Anteil 0..1, mit dem ein Betrieb wegen der Arbeitskräfte arbeitet.
export function workforceFactor(workforce, type) {
  if (!type.workers) return 1;
  const w = workforce[type.workers.tier];
  if (!w || !w.needed) return w?.available ? 1 : 0;
  return Math.min(1, w.available / w.needed);
}
