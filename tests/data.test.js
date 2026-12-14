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
