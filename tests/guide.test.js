import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { chainGoals, chainOf, supplyOf, usesOf } from '../src/core/guide.js';

const data = loadData();

test('Kette für Brot: Bäckerei ← Mehl (Mühle) ← Weizen (Weizenfeld)', () => {
  const [bakery] = chainOf(data, 'bread');
  assert.equal(bakery.building.id, 'bakery');
  const [mill] = bakery.inputs[0].producers;
  assert.equal(mill.building.id, 'mill');
  const [farm] = mill.inputs[0].producers;
  assert.equal(farm.building.id, 'wheat_farm');
  assert.deepEqual(farm.inputs, []);
});

test('Kette mit zwei Zutaten: Bier braucht Malz und Hopfen', () => {
  const [brewery] = chainOf(data, 'beer');
  assert.deepEqual(brewery.inputs.map((i) => i.good).sort(), ['hops', 'malt']);
});

test('Ziele: Bedürfnisse je Stufe ohne Wiederholung, danach Baumaterial', () => {
  const goals = chainGoals(data);
  const all = goals.flatMap((g) => g.goods);
  assert.equal(new Set(all).size, all.length);
  assert.ok(goals[0].goods.includes('fish'));
  const material = goals.find((g) => g.title === 'Baumaterial');
  assert.ok(material.goods.includes('bricks') && material.goods.includes('windows'));
  assert.ok(!material.goods.includes('coins'));
});

test('Verwendung einer Ware: Kohle in Giesserei, Glashütte, Goldschmelze', () => {
  const ids = usesOf(data, 'coal').buildings.map((b) => b.id);
  for (const id of ['foundry', 'glassworks', 'gold_smelter']) assert.ok(ids.includes(id), id);
  assert.ok(usesOf(data, 'fish').needs.length > 0);
});

test('Versorgung: wie viele Bewohner und Abnehmer ein Betrieb bedient', () => {
  const fish = supplyOf(data, data.buildingById.fisher);
  const fisherPerMinute = (data.buildingById.fisher.production.outputs.fish * 60) / data.buildingById.fisher.production.time;
  const tier1 = fish.residents.find((r) => r.tiers.includes('tier1'));
  const need = data.tierById.tier1.needs.find((n) => n.good === 'fish').perResidentPerMinute;
  assert.ok(Math.abs(tier1.residents - fisherPerMinute / need) < 1e-9);
  const potatoes = supplyOf(data, data.buildingById.potato_farm);
  assert.ok(potatoes.buildings.some((b) => b.building === 'distillery' && b.count > 0));
  assert.deepEqual(supplyOf(data, data.buildingById.house), { residents: [], buildings: [] });
});
