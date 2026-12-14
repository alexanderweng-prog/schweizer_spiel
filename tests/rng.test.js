import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng, deriveSeed, hashString } from '../src/core/rng.js';
import { createNoise } from '../src/core/noise.js';

const sequence = (rng, n) => Array.from({ length: n }, () => rng.next());

test('gleicher Seed ergibt dieselbe Zufallsfolge', () => {
  assert.deepEqual(sequence(createRng('insel'), 20), sequence(createRng('insel'), 20));
});

test('verschiedene Seeds ergeben verschiedene Folgen', () => {
  assert.notDeepEqual(sequence(createRng('a'), 5), sequence(createRng('b'), 5));
});

test('Zufallswerte liegen zwischen 0 und 1', () => {
  for (const v of sequence(createRng(42), 1000)) assert.ok(v >= 0 && v < 1);
});

test('deriveSeed ist stabil und hängt von allen Teilen ab', () => {
  assert.equal(deriveSeed('x', 1), deriveSeed('x', 1));
  assert.notEqual(deriveSeed('x', 1), deriveSeed('x', 2));
  assert.equal(typeof hashString('abc'), 'number');
});

test('shuffle verändert die Eingabe nicht und behält alle Elemente', () => {
  const input = [1, 2, 3, 4, 5];
  const result = createRng(1).shuffle(input);
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
  assert.deepEqual([...result].sort(), input);
});

test('Noise ist reproduzierbar und liegt zwischen 0 und 1', () => {
  const a = createNoise(7);
  const b = createNoise(7);
  for (let i = 0; i < 200; i++) {
    const x = i * 0.37;
    const y = i * -0.21;
    assert.equal(a.fractal(x, y), b.fractal(x, y));
    const v = a.fractal(x, y);
    assert.ok(v >= 0 && v <= 1);
  }
});
