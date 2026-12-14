import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTerrain } from '../src/core/territory.js';
import { placeResources } from '../src/core/resources.js';
import { loadData } from './helpers.js';

const { region, resources } = loadData();
const terrainFor = (seed) => generateTerrain(seed, 80, 80, region.terrainGeneration);
const rule = (id) => resources.find((r) => r.id === id);

for (const seed of ['a', 'b', 'c']) {
  test(`Seed ${seed}: jeder Rohstoff liegt nur auf erlaubtem Gelände und im erlaubten Küstenabstand`, () => {
    const territory = terrainFor(seed);
    const placed = placeResources(territory, resources, region.resources, seed);
    placed.forEach((id, i) => {
      if (!id) return;
      const r = rule(id);
      assert.ok(r.terrain.includes(territory.terrain[i]), `${id} auf ${territory.terrain[i]}`);
      const d = territory.coastDistance[i];
      if (r.coastDistance?.min !== undefined) assert.ok(d >= r.coastDistance.min);
      if (r.coastDistance?.max !== undefined) assert.ok(d <= r.coastDistance.max);
    });
  });
}

test('Regeln aus dem Konzept: Fisch nur an der Küste, Wald nicht direkt am Meer', () => {
  const territory = terrainFor('a');
  const placed = placeResources(territory, resources, region.resources, 'a');
  placed.forEach((id, i) => {
    if (id === 'fish') assert.ok(territory.terrain[i] === 'sea' && territory.coastDistance[i] <= 2);
    if (id === 'forest') assert.ok(territory.coastDistance[i] >= 3);
  });
});

test('alle Rohstoffe der Region kommen vor', () => {
  const territory = terrainFor('a');
  const placed = new Set(placeResources(territory, resources, region.resources, 'a'));
  for (const id of region.resources) assert.ok(placed.has(id), `${id} fehlt`);
});

test('nicht erlaubte Rohstoffe werden nicht verteilt', () => {
  const territory = terrainFor('a');
  const placed = placeResources(territory, resources, ['forest', 'fish'], 'a');
  assert.ok(placed.every((id) => id === null || id === 'forest' || id === 'fish'));
});

test('gleicher Seed ergibt dieselbe Verteilung', () => {
  const territory = terrainFor('a');
  assert.deepEqual(
    placeResources(territory, resources, region.resources, 'x'),
    placeResources(territory, resources, region.resources, 'x'),
  );
});
