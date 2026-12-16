// Statistik: alle `stats.interval` Sekunden (data/rules.json) eine Momentaufnahme, höchstens `stats.samples` Stück.
// Aufnahme: { t, coins, residents: { stufe: n }, stock: { gebiet: { ware: n } } } (nur besiedelte Gebiete,
// nur Waren über 0). Die Aufnahmen werden nicht gespeichert; nach dem Laden beginnt der Verlauf neu.

const hasStore = (game, territoryId) =>
  game.buildings.some((b) => b.territoryId === territoryId && !b.site && game.data.buildingById[b.type].warehouse);

// Bewohner je Stufe: Häuser und feste Bewohner (Hafen, Handelsposten). Mit territoryId nur auf diesem Gebiet.
export function residentsByTier(game, territoryId = null) {
  const result = {};
  for (const b of game.buildings) {
    if (b.site || (territoryId && b.territoryId !== territoryId)) continue;
    const tier = b.tier || game.data.buildingById[b.type].residents?.tier;
    if (tier) result[tier] = (result[tier] || 0) + (b.residents || 0);
  }
  return result;
}

function snapshot(game) {
  const stock = {};
  for (const t of game.world.territories) {
    if (!hasStore(game, t.id)) continue;
    stock[t.id] = Object.fromEntries(
      Object.entries(game.stock[t.id]).filter(([, n]) => n >= 1).map(([id, n]) => [id, Math.floor(n)]),
    );
  }
  return { t: game.time, coins: Math.floor(game.coins), residents: residentsByTier(game), stock };
}

export function recordStats(game) {
  const rules = game.data.rules.stats;
  if (!rules) return;
  game.stats ??= { samples: [], next: 0 };
  if (game.time < game.stats.next) return;
  game.stats.next = game.time + rules.interval;
  game.stats.samples.push(snapshot(game));
  if (game.stats.samples.length > rules.samples) game.stats.samples.shift();
}

const samplesOf = (game) => game.stats?.samples || [];

// Zeitpunkte (Spielsekunden) und Werte für ein Diagramm.
export const sampleTimes = (game) => samplesOf(game).map((s) => s.t);
export const stockSeries = (game, territoryId, good) => samplesOf(game).map((s) => s.stock[territoryId]?.[good] || 0);
export const tierSeries = (game, tier) => samplesOf(game).map((s) => s.residents[tier] || 0);
export const coinSeries = (game) => samplesOf(game).map((s) => s.coins);

// Waren, die im Verlauf auf dem Gebiet einmal vorrätig waren (für die Auswahl im Fenster).
export function goodsSeen(game, territoryId) {
  const seen = new Set();
  for (const s of samplesOf(game)) Object.keys(s.stock[territoryId] || {}).forEach((id) => seen.add(id));
  return game.data.goods.filter((g) => seen.has(g.id)).map((g) => g.id);
}
