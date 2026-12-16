// Spielhilfe: Produktionsketten und Warenbezüge, berechnet aus den Spieldaten. Enthält keine Darstellung.

// Gebäude, die eine Ware herstellen.
export const producersOf = (data, goodId) => data.buildings.filter((b) => b.production?.outputs?.[goodId]);

// Gebäude, die eine Ware verbrauchen (als Rohstoff im Betrieb).
export const consumersOf = (data, goodId) => data.buildings.filter((b) => b.production?.inputs?.[goodId]);

// Kette einer Ware rückwärts: { good, building, inputs: [Kette...] } je Hersteller.
// `seen` verhindert Endlosschleifen, falls eine Kette einmal im Kreis läuft.
export function chainOf(data, goodId, seen = new Set()) {
  if (seen.has(goodId)) return [];
  const next = new Set(seen).add(goodId);
  return producersOf(data, goodId).map((building) => ({
    good: goodId,
    building,
    inputs: Object.keys(building.production.inputs || {}).map((input) => ({
      good: input,
      producers: chainOf(data, input, next),
    })),
  }));
}

// Wofür eine Ware gebraucht wird: Betriebe, Bedürfnisse, Baukosten, Aufstiegskosten.
export function usesOf(data, goodId) {
  return {
    buildings: consumersOf(data, goodId),
    needs: data.tiers.filter((t) => t.needs.some((n) => n.good === goodId)),
    construction: [...data.buildings, ...(data.transports || [])].filter((b) => b.cost?.[goodId]),
    upgrades: data.tiers.filter((t) => t.upgrade?.cost?.[goodId]),
  };
}

// Ziele der Ketten: zuerst die Bedürfnisse je Stufe (nur neue), dann Baumaterial.
export function chainGoals(data) {
  const goals = [];
  const known = new Set();
  for (const tier of data.tiers) {
    const goods = tier.needs.map((n) => n.good).filter((g) => !known.has(g));
    goods.forEach((g) => known.add(g));
    if (goods.length) goals.push({ title: `Bedürfnisse ${tier.name}`, goods });
  }
  const material = new Set();
  for (const item of [...data.buildings, ...(data.transports || []), ...data.tiers.map((t) => t.upgrade || {})]) {
    for (const good of Object.keys(item.cost || {})) if (good !== 'coins' && !known.has(good)) material.add(good);
  }
  if (material.size) goals.push({ title: 'Baumaterial', goods: data.goods.map((g) => g.id).filter((g) => material.has(g)) });
  // Handelswaren: hergestellt, aber weder Bedürfnis noch Baumaterial noch Zutat (z. B. Emmentaler).
  const trade = data.goods
    .map((g) => g.id)
    .filter((g) => !known.has(g) && !material.has(g) && producersOf(data, g).length && !consumersOf(data, g).length);
  if (trade.length) goals.push({ title: 'Handelswaren', goods: trade });
  return goals;
}

// Wen ein Betrieb bei vollem Betrieb versorgt, aus den Daten gerechnet:
// [{ good, tiers: [stufe...], residents, houses }] für Bedürfnisse (Stufen mit gleichem Verbrauch zusammengefasst)
// und [{ good, building, count }] für Betriebe, die die Ware weiterverarbeiten.
export function supplyOf(data, type) {
  const p = type.production;
  const result = { residents: [], buildings: [] };
  if (!p?.outputs) return result;
  for (const [good, amount] of Object.entries(p.outputs)) {
    const perMinute = (amount * 60) / p.time;
    const byRate = new Map();
    for (const tier of data.tiers) {
      const need = tier.needs.find((n) => n.good === good);
      if (!need) continue;
      const residents = perMinute / need.perResidentPerMinute;
      const key = residents.toFixed(3);
      if (!byRate.has(key)) byRate.set(key, { good, tiers: [], residents, houses: residents / tier.maxResidents });
      byRate.get(key).tiers.push(tier.id);
    }
    result.residents.push(...byRate.values());
    for (const c of consumersOf(data, good)) {
      const uses = (c.production.inputs[good] * 60) / c.production.time;
      result.buildings.push({ good, building: c.id, count: perMinute / uses });
    }
  }
  return result;
}
