// Rohstoffe nach den Regeln aus data/resources.json auf ein Gebiet verteilen.
// Jede Kachel erhält höchstens einen Rohstoff. Die Reihenfolge in der Datei ist die Priorität.
import { createNoise } from './noise.js';
import { deriveSeed } from './rng.js';

function withinCoastDistance(rule, distance) {
  const range = rule.coastDistance;
  if (!range) return true;
  if (range.min !== undefined && distance < range.min) return false;
  if (range.max !== undefined && distance > range.max) return false;
  return true;
}

export function placeResources(territory, resourceDefs, allowedIds, seed) {
  const { width, terrain, coastDistance } = territory;
  const rules = resourceDefs
    .filter((def) => allowedIds.includes(def.id))
    .map((def) => ({ ...def, field: createNoise(deriveSeed(seed, 'resource', def.id)) }));

  return terrain.map((t, i) => {
    const x = i % width;
    const y = (i - x) / width;
    const rule = rules.find(
      (r) =>
        r.terrain.includes(t) &&
        withinCoastDistance(r, coastDistance[i]) &&
        r.field.fractal(x * r.noise.scale, y * r.noise.scale) >= r.noise.threshold,
    );
    return rule ? rule.id : null;
  });
}
