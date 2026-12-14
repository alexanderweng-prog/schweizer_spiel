import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTerrain } from '../src/core/territory.js';
import { floodFill, forEachNeighbor } from '../src/core/grid.js';
import { loadData } from './helpers.js';

const { region } = loadData();
const params = region.terrainGeneration;
const W = 80;
const H = 80;
const isLand = (t) => t !== 'sea' && t !== 'lake';

test('gleicher Seed ergibt dasselbe Gelände', () => {
  assert.deepEqual(generateTerrain('s1', W, H, params).terrain, generateTerrain('s1', W, H, params).terrain);
});

test('verschiedene Seeds ergeben verschiedenes Gelände', () => {
  assert.notDeepEqual(generateTerrain('s1', W, H, params).terrain, generateTerrain('s2', W, H, params).terrain);
});

for (const seed of ['a', 'b', 'c', 'd', 'e']) {
  test(`Seed ${seed}: Rand ist Meer, genau eine Landmasse, Küste liegt am Meer`, () => {
    const { terrain } = generateTerrain(seed, W, H, params);

    for (let x = 0; x < W; x++) {
      assert.equal(terrain[x], 'sea');
      assert.equal(terrain[(H - 1) * W + x], 'sea');
    }

    const landIndices = terrain.flatMap((t, i) => (isLand(t) ? [i] : []));
    assert.ok(landIndices.length > 500, 'Insel ist zu klein');
    const reached = floodFill(W, H, [landIndices[0]], (i) => isLand(terrain[i]));
    assert.ok(landIndices.every((i) => reached[i]), 'mehr als eine Landmasse');

    terrain.forEach((t, i) => {
      let touchesSea = false;
      forEachNeighbor(W, H, i, (n) => { if (terrain[n] === 'sea') touchesSea = true; });
      if (isLand(t)) assert.equal(t === 'coast', touchesSea, `Kachel ${i}`);
    });
  });
}

test('Abstand zur Küste: Küste und Meer direkt am Land haben Abstand 1', () => {
  const { terrain, coastDistance } = generateTerrain('a', W, H, params);
  terrain.forEach((t, i) => {
    if (t === 'coast') assert.equal(coastDistance[i], 1);
    let touchesLand = false;
    forEachNeighbor(W, H, i, (n) => { if (isLand(terrain[n])) touchesLand = true; });
    if (t === 'sea' && touchesLand) assert.equal(coastDistance[i], 1);
  });
});
