// Arbeitskräfte: Die Bewohner einer Stufe arbeiten in den Betrieben ihrer Insel.
// Betriebe brauchen `workers: { tier, count }`. Fehlen Leute, arbeiten alle Betriebe,
// die diese Stufe brauchen, im selben Verhältnis langsamer (wie in Anno).

const needsWorkers = (game, b) => {
  const type = game.data.buildingById[b.type];
  return type.workers && b.connected && !b.paused && !b.site ? type.workers : null;
};

// { [stufe]: { available, needed } } für ein Gebiet. Nur verbundene Häuser stellen Leute.
export function workforceOf(game, territoryId) {
  const result = {};
  const entry = (tier) => (result[tier] ??= { available: 0, needed: 0 });
  for (const b of game.buildings) {
    if (b.territoryId !== territoryId || b.site) continue;
    const fixed = game.data.buildingById[b.type].residents; // z. B. Bewohner im Hafen
    if (b.tier && b.connected) entry(b.tier).available += b.residents;
    else if (fixed && b.connected) entry(fixed.tier).available += b.residents;
    const workers = needsWorkers(game, b);
    if (workers) entry(workers.tier).needed += workers.count;
  }
  return result;
}

// Anteil 0..1, mit dem ein Betrieb wegen der Arbeitskräfte arbeitet.
export function workforceFactor(workforce, type) {
  if (!type.workers) return 1;
  const w = workforce[type.workers.tier];
  if (!w || !w.needed) return w?.available ? 1 : 0;
  return Math.min(1, w.available / w.needed);
}
