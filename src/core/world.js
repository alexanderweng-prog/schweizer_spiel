// Weltkarte: Meer mit Gebieten. Jedes Gebiet hat einen eigenen, aus dem Welt-Seed abgeleiteten Seed.
import { createRng, deriveSeed } from './rng.js';
import { generateTerrain } from './territory.js';
import { placeResources } from './resources.js';
import { countResources, findStart, meetsRequirements } from './fairness.js';

// Erzeugt ein Gebiet. Scheitert die Fairness-Prüfung, wird mit Seed + Versuchsnummer neu gewürfelt.
export function generateTerritory(seed, entry, region, data) {
  const { fairness } = region;
  for (let attempt = 0; attempt < fairness.maxAttempts; attempt++) {
    const attemptSeed = deriveSeed(seed, 'attempt', attempt);
    const territory = generateTerrain(attemptSeed, entry.width, entry.height, region.terrainGeneration);
    territory.resource = placeResources(territory, data.resources, region.resources, attemptSeed);

    if (!meetsRequirements(countResources(territory), fairness.wholeTerritory)) continue;
    const start = findStart(territory, fairness, createRng(deriveSeed(attemptSeed, 'start')));
    if (!start) continue;

    return { ...territory, id: entry.id, name: entry.name, x: entry.x, y: entry.y, seed, attempt, start };
  }
  throw new Error(`Gebiet ${entry.id}: keine faire Karte nach ${fairness.maxAttempts} Versuchen`);
}

export function createWorld(seed, region, data) {
  const territories = region.territories.map((entry) =>
    generateTerritory(deriveSeed(seed, 'territory', entry.id), entry, region, data),
  );
  return { seed: String(seed), regionId: region.id, ...region.world, territories };
}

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
