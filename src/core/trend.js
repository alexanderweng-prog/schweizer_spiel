// Verlauf des Vorrats: alle paar Sekunden ein Abbild je Gebiet. Daraus die Veränderung pro Minute
// über das Zeitfenster `rules.trendWindow`. Gemessen wird, was wirklich geschah (Produktion, Verbrauch,
// Bauen, Laden). Der Verlauf wird nicht gespeichert.
const SAMPLE_EVERY = 5;

export function recordTrend(game) {
  game.trend ??= [];
  const last = game.trend[game.trend.length - 1];
  if (last && game.time - last.time < SAMPLE_EVERY) return;
  const stock = Object.fromEntries(Object.entries(game.stock).map(([id, goods]) => [id, { ...goods }]));
  game.trend.push({ time: game.time, stock });
  const window = game.data.rules.trendWindow;
  while (game.trend.length > 2 && game.time - game.trend[1].time >= window) game.trend.shift();
}

// Veränderung je Ware pro Minute auf einem Gebiet; leer, solange zu wenig Verlauf da ist.
export function trendOf(game, territoryId) {
  const oldest = game.trend?.find((s) => s.stock[territoryId]);
  const span = oldest ? game.time - oldest.time : 0;
  if (span < SAMPLE_EVERY * 2) return {};
  const now = game.stock[territoryId];
  return Object.fromEntries(Object.keys(now).map((g) => [g, ((now[g] - (oldest.stock[territoryId][g] || 0)) * 60) / span]));
}
