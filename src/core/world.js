// Weltkarte: Meer mit Gebieten. Jedes Gebiet hat einen eigenen, aus dem Welt-Seed abgeleiteten Seed.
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
  const startRules = entry.fairStart ? fairness : { startRadius: 0, nearStart: {} };
  for (let attempt = 0; attempt < fairness.maxAttempts; attempt++) {
    const attemptSeed = deriveSeed(seed, 'attempt', attempt);
    const territory = generateTerrain(attemptSeed, entry.width, entry.height, terrainParams);
    territory.resource = placeResources(territory, rules, entry.resources || region.resources, attemptSeed);

    if (!meetsRequirements(countResources(territory), entry.requires || {})) continue;
    const start = findStart(territory, startRules, createRng(deriveSeed(attemptSeed, 'start')));
    if (!start) continue;

    return {
      ...territory,
      id: entry.id,
      name: entry.name,
      x: entry.x,
      y: entry.y,
      home: !!entry.home,
      owner: entry.owner || null,
      trader: entry.trader || null,
      seed,
      attempt,
      start,
    };
  }
  throw new Error(`Gebiet ${entry.id}: keine passende Karte nach ${fairness.maxAttempts} Versuchen`);
}

export function createWorld(seed, region, data) {
  const territories = region.territories.map((entry) =>
    generateTerritory(deriveSeed(seed, 'territory', entry.id), entry, region, data),
  );
  return { seed: String(seed), regionId: region.id, ...region.world, territories };
}

export const homeTerritory = (world) => world.territories.find((t) => t.home) || world.territories[0];

// Was liegt auf der Weltkachel (wx, wy)? Ausserhalb der Gebiete ist offenes Meer.
export function tileAt(world, wx, wy) {
  if (wx < 0 || wy < 0 || wx >= world.width || wy >= world.height) return null;
  for (const t of world.territories) {
    const lx = wx - t.x;
    const ly = wy - t.y;
    if (lx >= 0 && ly >= 0 && lx < t.width && ly < t.height) {
      const i = ly * t.width + lx;
      return { territory: t, terrain: t.terrain[i], resource: t.resource[i] };
    }
  }
  return { territory: null, terrain: 'sea', resource: null };
}
