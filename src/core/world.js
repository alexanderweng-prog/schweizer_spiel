// Weltkarte: Meer mit Gebieten. Jedes Gebiet hat einen eigenen, aus dem Welt-Seed abgeleiteten Seed.
// Weitere Karten (z. B. die Schweiz, data.extraRegions) liegen rechts neben der Seekarte im selben
// Koordinatenraum; so bleiben alle Kachelkoordinaten eindeutig. Jede Karte hat ihren eigenen Hintergrund
// (Meer bzw. Gebirge) und wird für sich angezeigt.
import { createRng, deriveSeed } from './rng.js';
import { generateTerrain } from './territory.js';
import { placeResources } from './resources.js';
import { countResources, findStart, meetsRequirements } from './fairness.js';

// Rohstoffregeln eines Gebiets: allgemeine Regeln, ergänzt um gebietseigene Abweichungen.
function resourceRulesFor(entry, data) {
  return data.resources.map((def) => {
    const override = entry.resourceOverrides?.[def.id];
    return override ? { ...def, ...override, noise: { ...def.noise, ...override.noise } } : def;
  });
}

// Erzeugt ein Gebiet. Scheitert eine Prüfung, wird mit Seed + Versuchsnummer neu gewürfelt.
// Nur das Startgebiet (fairStart) muss die Fairness-Regeln in Startnähe erfüllen.
// Ein Gebiet kann einzelne Werte der Geländeerzeugung abweichend festlegen (z. B. gebirgiger).
export function generateTerritory(seed, entry, region, data) {
  const { fairness } = region;
  const rules = resourceRulesFor(entry, data);
  const terrainParams = { ...region.terrainGeneration, ...entry.terrainGeneration };
  // Eigene Startregeln am Gebiet (`fairness`) gehen vor, z. B. für Startinseln der Konkurrenten in der Karibik.
  const startRules = entry.fairStart ? { ...fairness, ...entry.fairness } : { startRadius: 0, nearStart: {} };
  for (let attempt = 0; attempt < fairness.maxAttempts; attempt++) {
    const attemptSeed = deriveSeed(seed, 'attempt', attempt);
    const territory = generateTerrain(attemptSeed, entry.width, entry.height, terrainParams);
    territory.resource = placeResources(territory, rules, entry.resources || region.resources, attemptSeed);

    if (!meetsRequirements(countResources(territory), entry.requires || {})) continue;
    const start = terrainParams.landlocked
      ? findEntry(territory, entry.entry, entry.entryDepth)
      : findStart(territory, startRules, createRng(deriveSeed(attemptSeed, 'start')));
    if (!start) continue;

    return {
      ...territory,
      id: entry.id,
      name: entry.name,
      x: entry.x,
      y: entry.y,
      map: entry.map || region.id,
      home: !!entry.home,
      rivalStart: entry.rivalStart || null, // Startinsel dieses Konkurrenten (data/rivals.json)
      gate: entry.gate || null,
      unlock: entry.unlock || null,
      owner: entry.owner || null,
      random: !!entry.random,
      trader: entry.trader || null,
      seed,
      attempt,
      start,
    };
  }
  throw new Error(`Gebiet ${entry.id}: keine passende Karte nach ${fairness.maxAttempts} Versuchen`);
}

// Tal ohne Küste: Eingang ist die Flachland-Kachel, die der genannten Seite am nächsten liegt.
// Talstart: die Ebene, die einem Punkt auf der Mittellinie am nächsten liegt, `depth` (Anteil) vom Rand `side` entfernt.
// So steht der Handelsposten im Tal und nicht am Gebirgsrand.
const ENTRY_POINT = {
  north: (w, h, d) => [w / 2, h * d],
  south: (w, h, d) => [w / 2, h * (1 - d)],
  west: (w, h, d) => [w * d, h / 2],
  east: (w, h, d) => [w * (1 - d), h / 2],
};
function findEntry(territory, side = 'north', depth = 0.25) {
  const [px, py] = ENTRY_POINT[side](territory.width, territory.height, depth);
  let best = null;
  territory.terrain.forEach((t, i) => {
    if (t !== 'plains' || territory.resource[i]) return;
    const x = i % territory.width;
    const y = (i - x) / territory.width;
    const d = Math.hypot(x - px, y - py);
    if (!best || d < best.d) best = { x, y, d };
  });
  return best && { x: best.x, y: best.y };
}

const MAP_GAP = 40;

// Zufallsinseln einer Karte (`randomIslands` in den Regionsdaten): Grösse, Namen und Vorkommen aus dem Seed.
// Jede Insel hat die Grundvorkommen (`always`) und dazu einige aus `extra`.
function randomIslands(seed, region) {
  const def = region.randomIslands;
  if (!def) return [];
  const rng = createRng(deriveSeed(seed, 'islands', region.id));
  const between = (min, max) => min + Math.floor(rng.next() * (max - min + 1));
  const names = rng.shuffle(def.names);
  return Array.from({ length: def.count }, (_, i) => {
    const size = between(def.minSize, def.maxSize);
    const extra = rng.shuffle(def.extra).slice(0, between(def.extraCount[0], def.extraCount[1]));
    return {
      id: `${region.id}_isle_${i + 1}`,
      name: names[i % names.length] + (i >= names.length ? ` ${Math.floor(i / names.length) + 1}` : ''),
      width: size,
      height: Math.max(def.minSize, size + between(-6, 6)),
      resources: [...def.always, ...extra],
      random: true,
    };
  });
}

// Lage der Gebiete einer Karte aus dem Seed (`layout` in den Regionsdaten), damit jedes Spiel anders aussieht.
// Das Startgebiet liegt in der Mitte (`startZone`: Anteil der Kartenbreite um die Mitte), die anderen irgendwo
// mit mindestens `gap` Kacheln Meer dazwischen und `margin` zum Rand. Passt eine Zufallsinsel nicht mehr hin,
// fällt sie weg; ohne `layout` gelten die festen x/y aus den Daten.
export function layoutTerritories(seed, region, entries) {
  const layout = region.layout;
  if (!layout) return entries;
  const rng = createRng(deriveSeed(seed, 'layout', region.id));
  const { width, height } = region.world;
  const placed = [];
  const free = (x, y, e) =>
    placed.every((p) => x + e.width + layout.gap <= p.x || p.x + p.width + layout.gap <= x || y + e.height + layout.gap <= p.y || p.y + p.height + layout.gap <= y);
  const result = [];
  const ordered = [
    ...entries.filter((e) => e.home),
    ...entries.filter((e) => e.rivalStart),
    ...entries.filter((e) => !e.home && !e.rivalStart && !e.random),
    ...entries.filter((e) => e.random),
  ];
  const starts = [];
  for (const entry of ordered) {
    if (entry.offMap) {
      result.push(entry);
      continue;
    }
    // Startinsel eines Konkurrenten: von vielen freien Plätzen der, der am weitesten von den anderen Starts liegt.
    if (entry.rivalStart) {
      let best = null;
      for (let attempt = 0; attempt < 400; attempt++) {
        const x = layout.margin + Math.floor(rng.next() * Math.max(1, width - 2 * layout.margin - entry.width));
        const y = layout.margin + Math.floor(rng.next() * Math.max(1, height - 2 * layout.margin - entry.height));
        if (!free(x, y, entry)) continue;
        const d = Math.min(...starts.map((s) => Math.hypot(s.x - (x + entry.width / 2), s.y - (y + entry.height / 2))), 1e9);
        if (!best || d > best.d) best = { x, y, d };
      }
      if (!best) throw new Error(`Gebiet ${entry.id}: kein Platz auf der Karte ${region.id}`);
      placed.push({ x: best.x, y: best.y, width: entry.width, height: entry.height });
      starts.push({ x: best.x + entry.width / 2, y: best.y + entry.height / 2 });
      result.push({ ...entry, x: best.x, y: best.y });
      continue;
    }
    const zone = entry.home ? layout.startZone : 1;
    const span = (size, total) => {
      const low = entry.home ? (total - total * zone) / 2 : layout.margin;
      const high = entry.home ? (total + total * zone) / 2 - size : total - layout.margin - size;
      return low + Math.floor(rng.next() * Math.max(1, high - low));
    };
    let spot = null;
    for (let attempt = 0; attempt < 400 && !spot; attempt++) {
      const x = span(entry.width, width);
      const y = span(entry.height, height);
      if (free(x, y, entry)) spot = { x, y };
    }
    if (!spot) {
      if (entry.random) continue;
      throw new Error(`Gebiet ${entry.id}: kein Platz auf der Karte ${region.id}`);
    }
    placed.push({ ...spot, width: entry.width, height: entry.height });
    if (entry.home) starts.push({ x: spot.x + entry.width / 2, y: spot.y + entry.height / 2 });
    result.push({ ...entry, ...spot });
  }
  return result;
}

// Alle Gebiete einer Region mit Lage: feste aus den Daten, dazu die Zufallsinseln.
const regionEntries = (seed, region) => layoutTerritories(seed, region, [...region.territories, ...randomIslands(seed, region)]);

// Ort ausserhalb der Karte (z. B. das Rheintor): kein Gelände, erreichbar nur über den Kartenrand (src/core/voyage.js).
function offMapPlace(entry) {
  return {
    id: entry.id, name: entry.name, offMap: true, description: entry.description || '', travelTime: entry.travelTime || 0,
    x: 0, y: 0, width: 0, height: 0, terrain: [], resource: [], map: null, start: null,
    home: false, gate: entry.gate || null, unlock: entry.unlock || null, owner: entry.owner || null, trader: entry.trader || null,
  };
}

export function createWorld(seed, region, data) {
  const territories = regionEntries(seed, region).map((entry) =>
    entry.offMap ? offMapPlace(entry) : generateTerritory(deriveSeed(seed, 'territory', entry.id), entry, region, data),
  );
  const maps = [{ id: region.id, name: region.name, x: 0, y: 0, ...region.world, background: 'sea' }];
  let offsetX = region.world.width + MAP_GAP;
  for (const extra of data.extraRegions || []) {
    maps.push({
      id: extra.id, name: extra.name, x: offsetX, y: 0, ...extra.world, background: extra.background,
      // Weitere Seekarte (z. B. Karibik): über den Kartenrand erreichbar (Reisezeit, Forschung, Einfahrt, Piraten).
      ...(extra.background === 'sea' && {
        description: extra.description || '', travelTime: extra.travelTime || 0, unlock: extra.unlock || null,
        entry: extra.entry || 'west', pirateFactor: extra.pirateFactor ?? 1,
      }),
    });
    for (const entry of regionEntries(seed, extra)) {
      const placed = { ...entry, x: entry.x + offsetX };
      territories.push(generateTerritory(deriveSeed(seed, 'territory', entry.id), placed, extra, data));
    }
    offsetX += extra.world.width + MAP_GAP;
  }
  return { seed: String(seed), regionId: region.id, ...region.world, territories, maps };
}

// Welche Karte enthält die Weltkachel? Welten ohne Kartenliste (Testkarten) sind eine einzige Meereskarte.
// Für Welten ohne Kartenliste wird die eine Karte einmal je Welt angelegt (gleiches Objekt bei jedem Aufruf).
const singleMap = new WeakMap();
function allMaps(world) {
  if (world.maps) return world.maps;
  if (!singleMap.has(world)) singleMap.set(world, [{ id: world.regionId || 'home', x: 0, y: 0, width: world.width, height: world.height, background: 'sea' }]);
  return singleMap.get(world);
}

export function mapAt(world, wx, wy) {
  const maps = allMaps(world);
  return maps.find((m) => wx >= m.x && wy >= m.y && wx < m.x + m.width && wy < m.y + m.height) || null;
}

export const mapById = (world, id) => (world.maps || []).find((m) => m.id === id) || null;

// Alle Karten mit Meer als Hintergrund (die Seekarte der Heimat und z. B. die Karibik).
export const seaMaps = (world) => allMaps(world).filter((m) => (m.background || 'sea') === 'sea');
export const isSeaMap = (map) => !!map && (map.background || 'sea') === 'sea';

// Ausdehnung aller Karten zusammen (für Wegsuche und Nebel, die mit Weltkoordinaten arbeiten).
export function worldExtent(world) {
  const maps = allMaps(world);
  return { width: Math.max(...maps.map((m) => m.x + m.width)), height: Math.max(...maps.map((m) => m.y + m.height)) };
}
export const territoryById = (world, id) => world.territories.find((t) => t.id === id) || null;

export const homeTerritory = (world) => world.territories.find((t) => t.home) || world.territories[0];

// Was liegt auf der Weltkachel (wx, wy)? Ausserhalb der Gebiete liegt der Hintergrund der Karte (Meer, Gebirge).
export function tileAt(world, wx, wy) {
  const map = mapAt(world, wx, wy);
  if (!map) return null;
  for (const t of world.territories) {
    const lx = wx - t.x;
    const ly = wy - t.y;
    if (lx >= 0 && ly >= 0 && lx < t.width && ly < t.height) {
      const i = ly * t.width + lx;
      return { territory: t, terrain: t.terrain[i], resource: t.resource[i] };
    }
  }
  return { territory: null, terrain: map.background, resource: null };
}
