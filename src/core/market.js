// Händler mit begrenztem Vorrat (Wunsch Nutzer, Wettbewerb): Jeder Händler (Händlerinsel, Freihafen, Tore) hat je Ware
// einen Vorrat. Wer kauft, leert ihn; wer verkauft, füllt ihn. Der Preis folgt dem Vorrat: wenig da = teurer,
// viel da = billiger (auch beim Ankauf, das ist der Preisdruck). Mit der Zeit kehrt der Vorrat zum Normalstand zurück.
// Spieler und Konkurrenten teilen sich denselben Vorrat. Werte in `market` (data/rules.json); ohne `enabled` feste Preise.
// Zustand: game.marketStock[gebiet][ware] (gespeichert).

const rules = (game) => game.data.rules.market;
export const marketOn = (game) => !!rules(game)?.enabled;

// Normalstand einer Ware: so viele Stück, wie für `value` Münzen zu haben sind, zwischen `min` und `max`.
export function normalStock(game, trader, good) {
  const r = rules(game);
  const price = trader.sells[good] ?? trader.buys[good];
  return Math.max(r.min, Math.min(r.max, Math.round(r.value / Math.max(1, price))));
}

function stockOf(game, territory) {
  if (!game.marketStock[territory.id]) {
    const t = territory.trader;
    const goods = new Set([...Object.keys(t.sells), ...Object.keys(t.buys)]);
    game.marketStock[territory.id] = Object.fromEntries([...goods].map((g) => [g, normalStock(game, t, g)]));
  }
  return game.marketStock[territory.id];
}

// Preisfaktor: 1 beim Normalstand, bis 1 + spread bei leerem Vorrat, bis 1 − spread beim Doppelten.
function factor(game, stock, normal) {
  const s = rules(game).spread;
  return 1 + Math.max(-s, Math.min(s, s * (1 - stock / normal)));
}

// Markt eines Händlers wie bei den Konkurrenten: { name, sells, buys, available }.
export function traderMarket(game, territory) {
  const trader = territory.trader;
  if (!marketOn(game)) return trader;
  const stock = stockOf(game, territory);
  const market = { name: trader.name, sells: {}, buys: {}, available: {} };
  for (const [good, base] of Object.entries(trader.sells)) {
    const normal = normalStock(game, trader, good);
    market.sells[good] = Math.max(1, Math.round(base * factor(game, stock[good], normal)));
    market.available[good] = Math.floor(stock[good]);
  }
  for (const [good, base] of Object.entries(trader.buys)) {
    const normal = normalStock(game, trader, good);
    market.buys[good] = Math.max(1, Math.round(base * factor(game, stock[good], normal)));
  }
  return market;
}

// Nach einem Handel: `bought` = der Händler hat verkauft (Vorrat sinkt), sonst angekauft (Vorrat steigt, bis 3× Normalstand).
export function traderTrade(game, territory, good, n, bought) {
  if (!marketOn(game) || !territory.trader) return;
  const stock = stockOf(game, territory);
  const normal = normalStock(game, territory.trader, good);
  stock[good] = bought ? Math.max(0, (stock[good] || 0) - n) : Math.min(normal * 3, (stock[good] || 0) + n);
}

// Vorrat kehrt zum Normalstand zurück: je Minute der Anteil `restock` des Normalstands.
export function updateMarkets(game, dt) {
  if (!marketOn(game) || !game.marketStock) return;
  for (const territory of game.world.territories) {
    const stock = game.marketStock[territory.id];
    if (!stock) continue;
    for (const good of Object.keys(stock)) {
      const normal = normalStock(game, territory.trader, good);
      const step = (normal * rules(game).restock * dt) / 60;
      const diff = normal - stock[good];
      stock[good] += Math.sign(diff) * Math.min(Math.abs(diff), step);
    }
  }
}
