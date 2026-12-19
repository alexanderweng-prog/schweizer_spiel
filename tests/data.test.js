import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';

const data = loadData();
const goods = new Set(data.goods.map((g) => g.id));
const goodOrCoins = (id) => id === 'coins' || goods.has(id);

test('ids sind eindeutig', () => {
  for (const key of ['terrain', 'resources', 'goods', 'buildings', 'tiers']) {
    const ids = data[key].map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, key);
  }
});

test('Rohstoffe liefern bekannte Waren und liegen auf bekanntem Gelände', () => {
  for (const r of data.resources) {
    assert.ok(goods.has(r.yields), r.id);
    for (const t of r.terrain) assert.ok(data.terrainById[t], `${r.id}: ${t}`);
  }
});

test('Gebäude verweisen nur auf bekannte Waren, Gelände, Rohstoffe und Stufen', () => {
  for (const b of data.buildings) {
    for (const id of Object.keys(b.cost)) assert.ok(goodOrCoins(id), `${b.id}: Kosten ${id}`);
    for (const t of b.terrain) assert.ok(data.terrainById[t], `${b.id}: ${t}`);
    if (b.nearResource) assert.ok(data.resourceById[b.nearResource.id], b.id);
    if (b.tier) assert.ok(data.tierById[b.tier], b.id);
    const p = b.production;
    if (p) for (const id of [...Object.keys(p.inputs || {}), ...Object.keys(p.outputs)]) assert.ok(goods.has(id), `${b.id}: ${id}`);
  }
});

test('Stufen verweisen auf bekannte Waren und Folgestufen', () => {
  for (const t of data.tiers) {
    for (const n of t.needs) assert.ok(goods.has(n.good), `${t.id}: ${n.good}`);
    if (t.upgrade) {
      assert.ok(data.tierById[t.upgrade.to], t.id);
      for (const id of Object.keys(t.upgrade.cost)) assert.ok(goodOrCoins(id), t.id);
    }
  }
});

test('Spielmodus passt zu Region und Gebäuden', () => {
  assert.equal(data.mode.region, data.region.id);
  assert.ok(data.buildingById[data.mode.startBuilding]?.warehouse);
  for (const id of Object.keys(data.mode.start.goods)) assert.ok(goods.has(id));
});

test('Gebiete liegen innerhalb der Weltkarte und überlappen sich nicht', () => {
  const { world } = data.region;
  const territories = data.region.territories.filter((t) => !t.offMap); // Orte ausserhalb der Karte haben keine Fläche
  for (const t of territories) {
    assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.width <= world.width && t.y + t.height <= world.height, t.id);
  }
  for (const a of territories) {
    for (const b of territories) {
      if (a === b) continue;
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      assert.ok(apart, `${a.id} überlappt ${b.id}`);
    }
  }
});

test('Händlerpreise nennen bekannte Waren und Verkauf ist teurer als Ankauf', () => {
  for (const t of data.region.territories.filter((e) => e.trader)) {
    const { sells, buys } = t.trader;
    for (const id of [...Object.keys(sells), ...Object.keys(buys)]) assert.ok(goods.has(id), id);
    for (const [id, price] of Object.entries(buys)) {
      if (sells[id] !== undefined) assert.ok(sells[id] > price, `${id}: sonst Gewinn ohne Arbeit`);
    }
  }
});

// Die Bauleiste zeigt nur Gebäude der angezeigten Karte; die Ziffern 1–0 reichen für 10 je Kategorie und Karte.
test('Jedes Gebäude gehört zu einer bekannten Kategorie, keine Kategorie hat mehr als 10 je Karte', () => {
  const data = loadData();
  const ids = data.categories.map((c) => c.id);
  for (const b of data.buildings) assert.ok(ids.includes(b.category), `${b.id}: ${b.category}`);
  const maps = new Set(['home', ...data.buildings.flatMap((b) => b.maps || [])]);
  for (const map of maps) {
    for (const id of ids) {
      const count = data.buildings.filter((b) => b.category === id && (b.maps || ['home']).includes(map)).length;
      assert.ok(count <= 10, `${id} auf ${map}: ${count}`);
    }
  }
});

test('Jede Gebäudeform aus den Daten ist gezeichnet', async () => {
  const { hasShape } = await import('../src/render/buildingShapes.js');
  const missing = loadData().buildings.filter((b) => b.look && !hasShape(b.look)).map((b) => `${b.id}: ${b.look}`);
  assert.deepEqual(missing, []);
});
