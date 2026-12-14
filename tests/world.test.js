import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, tileAt } from '../src/core/world.js';
import { countResources, countResourcesAround, findStart, meetsRequirements } from '../src/core/fairness.js';
import { createRng } from '../src/core/rng.js';
import { loadData } from './helpers.js';

const data = loadData();
const { region } = data;

test('gleicher Seed ergibt dieselbe Welt', () => {
  const a = createWorld('seed-1', region, data).territories[0];
  const b = createWorld('seed-1', region, data).territories[0];
  assert.deepEqual(a.terrain, b.terrain);
  assert.deepEqual(a.resource, b.resource);
  assert.deepEqual(a.start, b.start);
});

test('verschiedene Seeds ergeben verschiedene Welten', () => {
  const a = createWorld('seed-1', region, data).territories[0];
  const b = createWorld('seed-2', region, data).territories[0];
  assert.notDeepEqual(a.terrain, b.terrain);
});

test('die Welt enthält alle Gebiete aus den Regionsdaten', () => {
  const world = createWorld('x', region, data);
  assert.equal(world.territories.length, region.territories.length);
  assert.equal(world.width, region.world.width);
});

for (let s = 0; s < 20; s++) {
  test(`Seed ${s}: Start ist fair (Küste, Wald, Acker, Fisch in der Nähe, etwas Lehm)`, () => {
    const t = createWorld(`fair-${s}`, region, data).territories[0];
    const { x, y } = t.start;
    assert.equal(t.terrain[y * t.width + x], 'coast');
    const near = countResourcesAround(t, x, y, region.fairness.startRadius);
    assert.ok(meetsRequirements(near, region.fairness.nearStart), JSON.stringify(near));
    assert.ok((countResources(t).clay || 0) >= region.territories.find((e) => e.fairStart).requires.clay);
  });
}

test('findStart gibt null zurück, wenn kein Platz die Anforderungen erfüllt', () => {
  const territory = {
    width: 3,
    height: 1,
    terrain: ['sea', 'coast', 'plains'],
    resource: [null, null, 'forest'],
  };
  const rules = { startRadius: 2, nearStart: { forest: 1 } };
  assert.deepEqual(findStart(territory, rules, createRng(1)), { x: 1, y: 0 });
  assert.equal(findStart(territory, { ...rules, nearStart: { forest: 2 } }, createRng(1)), null);
});

test('zu strenge Fairness-Regeln führen zu einem verständlichen Fehler', () => {
  const strict = { ...region, fairness: { ...region.fairness, maxAttempts: 2, nearStart: { forest: 99999 } } };
  assert.throws(() => createWorld('x', strict, data), /keine passende Karte/);
});

test('tileAt: Gebiet, offenes Meer und ausserhalb der Karte', () => {
  const world = createWorld('x', region, data);
  const t = world.territories[0];
  const inside = tileAt(world, t.x + t.start.x, t.y + t.start.y);
  assert.equal(inside.territory, t);
  assert.equal(inside.terrain, 'coast');
  assert.deepEqual(tileAt(world, 0, 0), { territory: null, terrain: 'sea', resource: null });
  assert.equal(tileAt(world, -1, 0), null);
});

test('alle Gebiete aus den Daten werden erzeugt, mit Besitzer und Händler', () => {
  const world = createWorld('inseln', region, data);
  assert.deepEqual(world.territories.map((t) => t.id), region.territories.map((e) => e.id));
  assert.equal(world.territories.filter((t) => t.home).length, 1);
  const trader = world.territories.find((t) => t.owner === 'trader');
  assert.ok(trader.trader.sells);
});

for (let s = 0; s < 5; s++) {
  test(`Seed ${s}: die Lehminsel hat viel mehr Lehm als die Startinsel`, () => {
    const world = createWorld(`lehm-${s}`, region, data);
    const clay = (id) => countResources(world.territories.find((t) => t.id === id)).clay || 0;
    assert.ok(clay('clay') >= 60, `Lehminsel: ${clay('clay')}`);
    assert.ok(clay('clay') > 2 * clay('start'));
  });
}

test('jedes Gebiet hat eine eigene Karte (eigener Seed)', () => {
  const world = createWorld('eigen', region, data);
  const [a, b] = world.territories;
  assert.notEqual(a.seed, b.seed);
});
