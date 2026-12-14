import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceToRect, edgeTilesOf, sizeOf, tilesOf } from '../src/core/footprint.js';

test('sizeOf: Standard 1×1, Drehen tauscht Breite und Höhe', () => {
  assert.deepEqual(sizeOf({}), { w: 1, h: 1 });
  assert.deepEqual(sizeOf({ size: [2, 3] }), { w: 2, h: 3 });
  assert.deepEqual(sizeOf({ size: [2, 3] }, true), { w: 3, h: 2 });
});

test('tilesOf und edgeTilesOf', () => {
  assert.equal(tilesOf(5, 5, 3, 2).length, 6);
  const edge = edgeTilesOf(0, 0, 2, 2);
  assert.equal(edge.length, 8);
  assert.ok(edge.some((t) => t.x === -1 && t.y === 0));
  assert.ok(!edge.some((t) => t.x === -1 && t.y === -1), 'keine Ecken');
});

test('distanceToRect misst vom Rand der Grundfläche', () => {
  assert.equal(distanceToRect(1, 1, 0, 0, 3, 3), 0);
  assert.equal(distanceToRect(4, 1, 0, 0, 3, 3), 2);
  assert.equal(distanceToRect(3, 3, 0, 0, 3, 3), Math.SQRT2);
});
