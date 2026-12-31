// Konkurrenten (data/rivals.json): rechnen nach denselben Regeln wie der Spieler.
// Jeder Konkurrent ist eine eigene «Sicht» auf das Spiel (Object.create(game)): Welt, Karte, Belegung, Inselvorrat
// und Zeit teilt er mit dem Spiel, eigene Felder sind Kasse, Gebäude, Forschung, Zeitalter, Karren usw.
// So laufen Produktion, Bedürfnisse, Arbeitskräfte, Logistik und Bauen über dieselben Funktionen wie beim Spieler.
// Seine Inseln haben `owner` = Kennung des Konkurrenten; der Spieler kann dort nicht bauen und nicht besiedeln.
// Waren zwischen seinen Inseln und die Besiedlung reisen mit sichtbaren Schiffen (src/core/rivalShips.js, `ai.voyages`).
import { addBuilding, findFreeSpot, hasHarbor, onMap, storageCapacity } from './game.js';
import { runSettlements } from './economy.js';
import { traderMarket, traderTrade } from './market.js';
import { isHostile, treatyBonus, treatyOf, updateTreaty } from './treaty.js';
import { updateWar } from './war.js';
import { checkResearch, checkTierUnlocks } from './progress.js';
import { refresh } from './network.js';
import { createRng, deriveSeed } from './rng.js';
import { attachBuilding } from './game.js';
import { setDifficulty, updateEvents } from './events.js';
import { balance, materials, think } from './rivalAi.js';
import { finishShips, launchStartShips, updateRivalShips } from './rivalShips.js';

const OWN_FIELDS = ['coins', 'unlocked', 'researched', 'era', 'researchPoints', 'available', 'discovered', 'carts', 'transports', 'reserves', 'reputation', 'ai', 'events', 'rngState', 'nextEventAt', 'treaty', 'war', 'truceUntil'];
const BUILDING_FIELDS = ['id', 'type', 'x', 'y', 'rotated', 'working', 'progress', 'status', 'paused', 'tier', 'residents', 'growTimer', 'satisfaction', 'site', 'input', 'output', 'level', 'immune', 'damage', 'hitAt', 'wrecked'];

export const rulesOf = (game) => game.data.rivals;
export const rivalsOf = (game) => game.rivals || [];
export const rivalById = (game, id) => rivalsOf(game).find((r) => r.id === id) || null;
// Wem gehört ein Gebiet? Konkurrent oder null (Spieler, frei, Händler).
export const ownerOf = (game, territory) => (territory?.owner && rivalById(game, territory.owner)) || null;
export const paceOf = (rival) => rulesOf(rival).pace?.[rival.difficulty] ?? 1;
export const islandsOf = (rival) => rival.discovered.map((id) => rival.world.territories.find((t) => t.id === id)).filter((t) => hasHarbor(rival, t.id));

// Alle Gebäude aller Besitzer (für Darstellung und Auswahl).
export const allBuildings = (game) => (game.rivals?.length ? [...game.buildings, ...game.rivals.flatMap((r) => r.buildings)] : game.buildings);
// Wem gehört ein Gebäude? Konkurrent oder null (Spieler).
export const buildingOwner = (game, b) => rivalsOf(game).find((r) => r.buildings.includes(b)) || null;

// Startbonus und Wirtschaftsfaktoren der Konkurrenten je Schwierigkeit (`rivals` in data/difficulties.json).
const bonusOf = (game) => game.data.difficultyById[game.difficulty]?.rivals || {};

// Neue Sicht für einen Konkurrenten.
// Startgeld und Startwaren: allgemein `start`, je Konkurrent überschreibbar (`start` am Eintrag in data/rivals.json).
export const startOf = (game, def) => ({ ...rulesOf(game).start, ...def.start });

export function makeRival(game, def) {
  const data = game.data;
  const rival = Object.create(game);
  // Kennungen bleiben über alle Besitzer eindeutig.
  Object.defineProperty(rival, 'nextId', { get: () => game.nextId, set: (v) => (game.nextId = v), enumerable: false });
  const researched = [...(def.startResearched || [])];
  let era = data.eras[0].id;
  for (const id of researched) era = data.researchById[id]?.advanceEra || era;
  Object.assign(rival, {
    isRival: true,
    id: def.id,
    ownerId: def.id,
    name: def.name,
    color: def.color,
    map: def.map,
    base: game,
    coins: Math.round(startOf(game, def).coins * (bonusOf(game).startCoinsFactor ?? 1)),
    buildings: [],
    unlocked: data.buildings.filter((t) => t.unlock?.research && researched.includes(t.unlock.research)).map((t) => t.id),
    researched,
    era,
    researchPoints: 0,
    available: [...researched],
    discovered: [],
    carts: [],
    transports: [],
    routes: [],
    fleets: [],
    reserves: {},
    pathCache: undefined,
    netVersion: 0,
    roadVersions: {},
    reputation: 50,
    // Eigene Ereignisse (Brand, Sturm, Diebstahl …) mit eigenem Zufall, gleiche Häufigkeit wie beim Spieler.
    events: [],
    rngState: deriveSeed(game.seed, 'rivalEvents', def.id),
    nextEventAt: null,
    ai: { nextThink: 0, nextSettle: (game.time || 0) + rulesOf(game).settle.after, voyages: [], wants: {} },
  });
  setDifficulty(rival, game.difficulty);
  return rival;
}

const center = (t) => ({ x: t.x + t.width / 2, y: t.y + t.height / 2 });
export const travelTime = (from, to, speed) => {
  const a = center(from);
  const b = center(to);
  return Math.hypot(a.x - b.x, a.y - b.y) / speed;
};

// Ist ein Gebiet noch frei? Weder besessen noch vom Spieler besiedelt, und keine Reise eines Konkurrenten unterwegs dorthin.
export function isFree(game, t, except = null) {
  if (t.owner || t.trader || t.gate || t.offMap || t.home || !t.width || hasHarbor(game, t.id)) return false;
  return !rivalsOf(game).some((r) => r !== except && r.ai.voyages.some((v) => v.settle === t.id));
}

// Gründet eine Insel: Besitz, Hafen an der Küste, mitgebrachte Waren. Gibt true zurück, wenn es geklappt hat.
export function foundIsland(rival, territory, goods = {}) {
  territory.owner = rival.id;
  const harbor = rival.data.buildings.find((b) => b.harbor && onMap(rival, b, territory.map));
  const spot = harbor && findFreeSpot(rival, harbor.id, territory.x + territory.start.x, territory.y + territory.start.y, 14);
  if (!spot) {
    territory.owner = null;
    return false;
  }
  rival.discovered.push(territory.id);
  addBuilding(rival, harbor.id, spot.x, spot.y, spot.rotated);
  const stock = rival.stock[territory.id];
  for (const [good, n] of Object.entries(goods)) stock[good] = (stock[good] || 0) + n;
  refresh(rival);
  return true;
}

// Startinsel: die feste Startinsel des Konkurrenten (`rivalStart` in den Regionsdaten), sonst eine Zufallsinsel
// derselben Karte, möglichst weit weg vom Spieler und den anderen Konkurrenten.
function startIsland(game, def, taken) {
  const own = game.world.territories.find((t) => t.rivalStart === def.id && !t.owner && !hasHarbor(game, t.id));
  if (own) return own;
  const rng = createRng(deriveSeed(game.seed, 'rival', def.id));
  const others = [...game.world.territories.filter((t) => t.home), ...taken];
  const candidates = game.world.territories.filter((t) => t.map === def.map && t.random && isFree(game, t));
  const score = (t) => (others.length ? Math.min(...others.filter((o) => o.map === t.map).map((o) => travelTime(o, t, 1)), 9999) : 0);
  const ranked = candidates.map((t) => ({ t, s: score(t) + rng.next() * 20 })).sort((a, b) => b.s - a.s);
  return ranked[0]?.t || null;
}

// Konkurrenten zu Spielbeginn (oder beim Laden eines Spielstands ohne Konkurrenten).
// Wer `startAfter` hat (Forschung des Spielers, z. B. «Fahrt in die Karibik»), beginnt erst danach (`startPendingRivals`).
export function initRivals(game) {
  game.rivals = [];
  startPendingRivals(game);
  return game.rivals;
}

// Startet alle Konkurrenten, die noch fehlen und deren Bedingung erfüllt ist. Gibt Meldungen zurück.
export function startPendingRivals(game) {
  const news = [];
  game.rivals ??= [];
  for (const def of rulesOf(game)?.list || []) {
    if (game.rivals.some((r) => r.id === def.id)) continue;
    if (def.startAfter && !game.researched.includes(def.startAfter)) continue;
    const rival = startRival(game, def);
    if (rival && game.time > 0) news.push({ kind: 'started', rival, territory: islandsOf(rival)[0] });
  }
  return news;
}

function startRival(game, def) {
  const taken = game.rivals.map((r) => islandsOf(r)[0]).filter(Boolean);
  const island = startIsland(game, def, taken);
  if (!island) return null;
  const rival = makeRival(game, def);
  const goodsFactor = bonusOf(game).startGoodsFactor ?? 1;
  const goods = Object.fromEntries(Object.entries(startOf(game, def).goods).map(([g, n]) => [g, Math.round(n * goodsFactor)]));
  if (!foundIsland(rival, island, goods)) return null;
  launchStartShips(rival);
  game.rivals.push(rival);
  return rival;
}

// Ankunft einer Fahrt: Besiedeln oder Waren abladen. Ist die Insel inzwischen vergeben, gehen Ladung und Münzen
// zurück an die Ausgangsinsel. Gibt Meldungen zurück.
export function arrive(rival, v, { refundCoins = 0 } = {}) {
  const byId = (id) => rival.world.territories.find((t) => t.id === id);
  rival.coins += refundCoins;
  if (v.trade) {
    // Unsichtbare Fahrt zum Händler: dort tauschen, Gekauftes kommt gleich an.
    addGoods(rival, byId(v.from), tradeAtTrader(rival, v));
    return [];
  }
  if (v.settle) {
    const t = byId(v.settle);
    if (isFree(rival.base, t, rival) && foundIsland(rival, t, v.goods)) return [{ kind: 'settled', rival, territory: t }];
    rival.coins += v.coins || 0;
    addGoods(rival, byId(v.from), v.goods);
    return [];
  }
  addGoods(rival, byId(v.to), v.goods);
  return [];
}

// Unsichtbare Fahrten (ohne Seeweg oder aus älteren Spielständen) kommen nach ihrer Fahrzeit an.
function arrivals(rival) {
  const done = rival.ai.voyages.filter((v) => v.at != null && v.at <= rival.time);
  if (!done.length) return [];
  rival.ai.voyages = rival.ai.voyages.filter((v) => !done.includes(v));
  return done.flatMap((v) => arrive(rival, v));
}

// Beim Händler: Ladung verkaufen, dann die Einkaufsliste kaufen, soweit die Kasse reicht (über `coinReserve`).
// Gibt die gekaufte Ware zurück. Preise wie für den Spieler.
export function tradeAtTrader(rival, v) {
  const territory = rival.world.territories.find((t) => t.id === v.to);
  if (!territory?.trader) return { ...v.goods };
  // Je Ware zum aktuellen Preis (begrenzter Händler: der Preis ändert sich mit jedem Verkauf, src/core/market.js).
  for (const [good, n] of Object.entries(v.goods || {})) {
    const price = traderMarket(rival, territory).buys[good];
    if (price === undefined) continue;
    rival.coins += price * n;
    traderTrade(rival, territory, good, n, false);
  }
  const bought = {};
  for (const [good, want] of Object.entries(v.trade.buy || {})) {
    const market = traderMarket(rival, territory);
    const price = market.sells[good];
    if (price === undefined) continue;
    const n = Math.min(want, market.available?.[good] ?? Infinity, Math.floor((rival.coins - rulesOf(rival).coinReserve) / price));
    if (n <= 0) continue;
    rival.coins -= price * n;
    traderTrade(rival, territory, good, n, true);
    bought[good] = n;
  }
  return bought;
}

function addGoods(rival, territory, goods) {
  if (!territory) return;
  const stock = rival.stock[territory.id];
  const cap = storageCapacity(rival, territory.id);
  for (const [good, n] of Object.entries(goods || {})) stock[good] = Math.min(Math.max(cap, stock[good] || 0), (stock[good] || 0) + n);
}

// Ereignisse merken, damit die KI eine Abwehr (Feuerwache, Jäger, Polizeiwache) in die Nähe baut.
function noteThreats(rival, reports) {
  for (const r of reports) {
    if (!['started', 'spread', 'destroyed'].includes(r.kind) || !r.building) continue;
    const b = r.building;
    const threats = (rival.ai.threats ??= []);
    if (threats.some((x) => x.type === r.event.type && Math.hypot(x.x - b.x, x.y - b.y) < 8)) continue;
    threats.push({ type: r.event.type, territoryId: b.territoryId, x: b.x, y: b.y, w: b.w, h: b.h });
    if (threats.length > 12) threats.shift();
  }
}

// Ein Simulationsschritt aller Konkurrenten. Gibt Meldungen für die Oberfläche zurück.
export function updateRivals(game, dt) {
  const news = startPendingRivals(game);
  for (const [index, rival] of rivalsOf(game).entries()) {
    // Schiffe fahren in jedem Schritt (flüssige Darstellung), der Rest in gröberen Schritten.
    news.push(...updateRivalShips(game, rival, dt));
    // Versetzt beginnen, damit nicht alle im selben Schritt rechnen.
    rival.ai.pending ??= (index / rivalsOf(game).length) * (rulesOf(game).step || 0);
    // Konkurrenten rechnen in gröberen Schritten (`step` Sekunden), das spart Rechenzeit; die Regeln bleiben gleich.
    rival.ai.pending = (rival.ai.pending || 0) + dt;
    if (rival.ai.pending < (rulesOf(game).step || dt)) continue;
    const span = rival.ai.pending;
    rival.ai.pending = 0;
    runSettlements(rival, span);
    finishShips(rival, span);
    const events = updateEvents(rival);
    noteThreats(rival, events);
    // Zerstörte Gebäude (Brand) auf Inseln, die der Spieler kennt, melden.
    for (const r of events) {
      if (r.kind !== 'destroyed' || !game.discovered.includes(r.building.territoryId)) continue;
      news.push({ kind: 'burned', rival, territory: game.world.territories.find((t) => t.id === r.building.territoryId), building: r.building });
    }
    news.push(...updateReputation(game, rival, span));
    news.push(...updateTreaty(game, rival));
    news.push(...updateWar(game, rival, isHostile(game, rival)));
    checkResearch(rival);
    checkTierUnlocks(rival);
    news.push(...arrivals(rival));
    if (rival.time >= rival.ai.nextThink) {
      rival.ai.nextThink = rival.time + rulesOf(game).think / paceOf(rival);
      news.push(...think(rival));
    }
  }
  return news;
}

// ---- Spielstand -------------------------------------------------------------------------------

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

export const serializeRivals = (game) =>
  rivalsOf(game).map((r) => ({
    id: r.id,
    ...structuredClone({ ...pick(r, OWN_FIELDS), ai: { ...r.ai, market: undefined } }),
    buildings: r.buildings.map((b) => structuredClone(pick(b, BUILDING_FIELDS))),
  }));

export function restoreRivals(game, saved) {
  if (!saved) return initRivals(game);
  game.rivals = [];
  for (const s of saved) {
    const def = rulesOf(game).list.find((d) => d.id === s.id);
    if (!def) continue;
    const rival = makeRival(game, def);
    Object.assign(rival, structuredClone(pick(s, OWN_FIELDS)));
    for (const id of rival.discovered) {
      const t = game.world.territories.find((x) => x.id === id);
      if (t) t.owner = rival.id;
    }
    for (const b of s.buildings) attachBuilding(rival, structuredClone(b));
    refresh(rival);
    rival.transports ??= [];
    launchStartShips(rival);
    game.rivals.push(rival);
  }
  // Besiedlungsfahrten halten ihr Ziel frei (isFree), Besitz entsteht erst bei Ankunft.
  return game.rivals;
}

// ---- Handel am Hafen und Ansehen ---------------------------------------------------------------

// Grundpreis einer Ware: Mitte zwischen Kauf- und Verkaufspreis des Händlers derselben Karte (sonst der Heimat).
export function basePrice(game, good, map) {
  const traders = game.world.territories.filter((t) => t.trader && !t.offMap);
  const trader = (traders.find((t) => t.map === map) || traders[0])?.trader;
  const all = traders.map((t) => t.trader);
  for (const tr of [trader, ...all]) {
    const sell = tr?.sells[good];
    const buy = tr?.buys[good];
    if (sell !== undefined && buy !== undefined) return (sell + buy) / 2;
    if (buy !== undefined) return buy * 1.6;
    if (sell !== undefined) return sell * 0.6;
  }
  return null;
}

// Preisfaktor aus dem Ansehen: gutes Ansehen macht Kaufen billiger und Verkaufen teurer (50 = neutral).
const repFactor = (rival) => (50 - rival.reputation) / 200;

// Markt eines Konkurrenten an seinem Hafen: { name, sells, buys, available, wanted, closed }.
// Er verkauft, was über seinen Bedarf (`keep`) hinausgeht, billiger, je mehr er hat; er kauft, was er braucht und
// kaum hat, teurer, je knapper es ist. Unter `minReputation` handelt er nicht.
export function rivalMarket(game, rival, territory) {
  const cache = (rival.ai.market ??= {});
  const key = `${territory.id}/${Math.floor(game.time)}`;
  if (cache.key === key) return cache.value;
  const r = rulesOf(game).trade;
  // Geschlossen bei Feindschaft und (ohne Vertrag) unter `minReputation`; ein Vertrag gibt bessere Preise.
  const closed = isHostile(game, rival) || (!treatyOf(rival) && rival.reputation < r.minReputation);
  const bonus = treatyBonus(game, rival);
  const market = { name: rival.name, sells: {}, buys: {}, available: {}, wanted: {}, closed };
  if (!market.closed) {
    const stock = game.stock[territory.id];
    const bal = balance(rival, territory);
    const needed = new Set([...Object.keys(bal.used), ...materials(rival, territory)]);
    for (const good of game.data.goods) {
      const base = basePrice(game, good.id, territory.map);
      if (!base) continue;
      const have = Math.floor(stock[good.id] || 0);
      const keep = needed.has(good.id) ? r.keep : 0;
      const spare = Math.min(r.maxSell, have - keep);
      if (spare >= 1) {
        const plenty = Math.min(1, spare / 100);
        market.sells[good.id] = Math.max(1, Math.round(base * (1 + r.priceSpread - r.priceSpread * plenty) * (1 + repFactor(rival)) * (1 - bonus)));
        market.available[good.id] = spare;
      }
      if (needed.has(good.id) && have < r.want) {
        const short = 1 - have / r.want;
        market.buys[good.id] = Math.max(1, Math.round(base * (1 - r.priceSpread + r.priceSpread * short) * (1 - repFactor(rival)) * (1 + bonus)));
        market.wanted[good.id] = r.want - have;
      }
    }
  }
  cache.key = key;
  cache.value = market;
  return market;
}

// Handel mit dem Spieler: Ware und Münzen wechseln, das Ansehen steigt mit dem Umsatz.
export function tradeWithRival(game, rival, territory, good, n, price, playerBuys) {
  const stock = game.stock[territory.id];
  stock[good] = (stock[good] || 0) + (playerBuys ? -n : n);
  rival.coins += playerBuys ? n * price : -n * price;
  rival.reputation = Math.min(100, rival.reputation + (n * price) / rulesOf(game).trade.perCoins);
  if (rival.ai.market) rival.ai.market.key = null; // Preise neu rechnen
}

// Ansehen kehrt langsam zur Mitte zurück; besiedelt der Spieler eine Insel auf der Karte eines Konkurrenten, sinkt es.
export function updateReputation(game, rival, dt) {
  const r = rulesOf(game).trade;
  const drift = r.drift * dt;
  if (rival.reputation > 50) rival.reputation = Math.max(50, rival.reputation - drift);
  else if (rival.reputation < 50) rival.reputation = Math.min(50, rival.reputation + drift);
  const settled = game.buildings.filter((b) => game.data.buildingById[b.type].harbor).map((b) => b.territoryId);
  const known = (rival.ai.playerIslands ??= settled);
  const news = [];
  for (const id of settled) {
    if (known.includes(id)) continue;
    known.push(id);
    const t = game.world.territories.find((x) => x.id === id);
    if (t?.map !== rival.map) continue;
    rival.reputation = Math.max(0, rival.reputation - r.settlePenalty);
    news.push({ kind: 'reputation', rival, territory: t });
  }
  return news;
}

// Wie steht ein Konkurrent zum Spieler? Für die Anzeige.
export function reputationText(game, rival) {
  const v = rival.reputation;
  if (isHostile(game, rival) || (!treatyOf(rival) && v < rulesOf(game).trade.minReputation)) return 'feindlich (kein Handel)';
  if (v < 40) return 'misstrauisch';
  if (v <= 60) return 'neutral';
  if (v <= 80) return 'freundlich';
  return 'sehr freundlich';
}
