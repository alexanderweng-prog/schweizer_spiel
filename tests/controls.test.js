import test from 'node:test';
import assert from 'node:assert/strict';
import { tilesBetween } from '../src/input/controls.js';

test('tilesBetween liefert eine lückenlose Kette ohne Diagonalschritte', () => {
  const path = tilesBetween({ x: 0, y: 0 }, { x: 3, y: -2 });
  assert.deepEqual(path.at(-1), { x: 3, y: -2 });
  let prev = { x: 0, y: 0 };
  for (const p of path) {
    assert.equal(Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y), 1);
    prev = p;
  }
  assert.equal(path.length, 5);
});

test('tilesBetween für dieselbe Kachel ist leer', () => {
  assert.deepEqual(tilesBetween({ x: 2, y: 2 }, { x: 2, y: 2 }), []);
});
