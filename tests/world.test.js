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

test('die Welt enthält alle Gebiete aus den Regionsdaten und die Zufallsinseln', () => {
  const world = createWorld('x', region, data);
  const regions = [region, ...data.extraRegions];
  const fixed = regions.flatMap((r) => r.territories).length;
  const random = regions.reduce((n, r) => n + (r.randomIslands?.count || 0), 0);
  assert.ok(world.territories.length > fixed && world.territories.length <= fixed + random, String(world.territories.length));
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
  const ids = [...region.territories, ...data.extraRegions.flatMap((r) => r.territories)].map((e) => e.id);
  for (const id of ids) assert.ok(world.territories.some((t) => t.id === id), id);
  assert.equal(world.territories.filter((t) => t.home).length, 1);
  const trader = world.territories.find((t) => t.id === 'trader');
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

for (let s = 0; s < 5; s++) {
  test(`Seed ${s}: Gebiete liegen auf ihrer Karte und überlappen nicht (Abstand \`layout.gap\`), Start in der Mitte`, () => {
    const world = createWorld(`lage-${s}`, region, data);
    for (const map of world.maps) {
      const def = [region, ...data.extraRegions].find((r) => r.id === map.id);
      const gap = def.layout?.gap ?? 6;
      const list = world.territories.filter((t) => t.map === map.id && !t.offMap);
      for (const t of list) {
        assert.ok(t.x >= map.x && t.y >= map.y && t.x + t.width <= map.x + map.width && t.y + t.height <= map.y + map.height, t.id);
      }
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const [a, b] = [list[i], list[j]];
          const apart = a.x + a.width + gap <= b.x || b.x + b.width + gap <= a.x || a.y + a.height + gap <= b.y || b.y + b.height + gap <= a.y;
          assert.ok(apart, `${a.id} / ${b.id}`);
        }
      }
    }
    const start = world.territories.find((t) => t.home);
    const middle = (pos, size, total) => Math.abs(pos + size / 2 - total / 2) <= (total * region.layout.startZone) / 2;
    assert.ok(middle(start.x, start.width, region.world.width) && middle(start.y, start.height, region.world.height));
  });
}

test('Lage der Inseln hängt vom Seed ab, derselbe Seed ergibt dieselbe Lage', () => {
  const spots = (seed) => createWorld(seed, region, data).territories.map((t) => `${t.id}@${t.x},${t.y}`).join(' ');
  assert.equal(spots('gleich'), spots('gleich'));
  assert.notEqual(spots('eins'), spots('zwei'));
});
test('Spezialinseln haben ihren Schwerpunkt', () => {
  const world = createWorld('schwerpunkt', region, data);
  const count = (id) => countResources(world.territories.find((t) => t.id === id));
  assert.ok(count('ore').iron >= 40 && count('ore').coal >= 40);
  assert.ok(count('fields').farmland >= 500);
  assert.ok(count('fishers').fish >= 30);
  assert.ok(count('rock').copper >= 20 && count('rock').zinc >= 20 && count('rock').cement >= 20);
});

test('Schweiz: eigene Karte rechts der Seekarte, Täler mit Gebirge rundherum und Eingang', () => {
  const world = createWorld('schweiz', region, data);
  const swiss = world.maps.find((m) => m.id === 'swiss');
  assert.ok(swiss.x >= world.width, 'liegt rechts der Seekarte');
  const valley = world.territories.find((t) => t.id === 'deutschschweiz');
  assert.equal(valley.map, 'swiss');
  assert.ok(valley.x >= swiss.x && valley.x + valley.width <= swiss.x + swiss.width);
  assert.ok(!valley.terrain.includes('sea') && !valley.terrain.includes('coast'), 'kein Meer, keine Küste');
  assert.equal(valley.terrain[0], 'mountain', 'Rand ist Gebirge');
  assert.equal(valley.terrain[valley.start.y * valley.width + valley.start.x], 'plains');
  const counts = countResources(valley);
  assert.ok(counts.pasture >= 30 && counts.forest >= 30 && counts.farmland >= 30);
  // Zwischen den Tälern liegt Gebirge, ausserhalb aller Karten nichts.
  assert.equal(tileAt(world, swiss.x + 1, swiss.y + 1).terrain, 'mountain');
  assert.equal(tileAt(world, world.width + 5, 5), null);
  assert.equal(tileAt(world, 5, 5).terrain, 'sea');
});
