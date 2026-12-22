// Sichtbare Schiffe der Konkurrenten (Wunsch Nutzer): Warenausgleich zwischen ihren Inseln und Besiedlungsfahrten
// fahren mit echten Schiffen über die Seekarte. Werte in `ships` (data/rivals.json).
// Schiff: { id, type, name, x, y, path, cargo, hull?, job } — `job` = Kennung der Fahrt in `ai.voyages`.
// Fahrt: { id, shipId, phase: 'pickup' | 'go', from, to | settle, goods, coins, trade? }. Mit `trade: { buy }` geht
// sie zum Händler: Ladung verkaufen, `buy` kaufen, zurück zur Ausgangsinsel. Beim Abholen fährt ein freies
// Schiff zuerst leer zur Ausgangsinsel; die Ware (schon vom Vorrat abgezogen) kommt erst dort an Bord.
// Ohne Seeweg reist eine Fahrt wie früher unsichtbar mit Fahrzeit (`at`).
import { findPath, nearestPassable } from './pathfinding.js';
import { move, passableFor, shipName, speedOf } from './transport.js';
import { speedFactor } from './events.js';
import { mapAt, worldExtent } from './world.js';
import { arrive, islandsOf, rulesOf, rivalsOf, tradeAtTrader, travelTime } from './rivals.js';

const shipRules = (rival) => rulesOf(rival).ships || { type: 'small_merchant', start: 1, max: 3 };
const territoryById = (rival, id) => rival.world.territories.find((t) => t.id === id) || null;
const harborOf = (rival, territory) => rival.buildings.find((b) => b.territoryId === territory.id && rival.data.buildingById[b.type].harbor);

// Wasserkachel vor dem Hafen einer Insel (bei einer neuen Insel vor ihrem Startplatz).
export function dockSpot(rival, territory) {
  const h = harborOf(rival, territory);
  const x = h ? h.x + h.w / 2 : territory.x + territory.start.x;
  const y = h ? h.y + h.h / 2 : territory.y + territory.start.y;
  return nearestPassable(passableFor(rival, 'ship'), Math.floor(x), Math.floor(y), 12);
}

// Seeweg vom Schiff zur Kachel. Schiffe fahren fast immer zwischen denselben Anlegestellen: Wege (auch
// fehlgeschlagene) werden je Start und Ziel gemerkt (nicht gespeichert), sonst bremst die Wegsuche auf den grossen Karten.
const PATH_MEMO = new WeakMap();
const pathTo = (rival, ship, spot) => {
  if (!spot) return null;
  const from = { x: Math.floor(ship.x), y: Math.floor(ship.y) };
  if (from.x === spot.x && from.y === spot.y) return [];
  if (!PATH_MEMO.has(rival.world)) PATH_MEMO.set(rival.world, new Map());
  const memo = PATH_MEMO.get(rival.world);
  const key = `${from.x},${from.y}>${spot.x},${spot.y}`;
  if (!memo.has(key)) {
    const { width, height } = worldExtent(rival.world);
    memo.set(key, findPath(width, height, passableFor(rival, 'ship'), from, spot));
  }
  return memo.get(key)?.slice() ?? null;
};

const near = (ship, spot) => spot && Math.hypot(ship.x - (spot.x + 0.5), ship.y - (spot.y + 0.5)) <= 3;

// Neues Schiff vor dem Hafen einer Insel.
function launch(rival, territory, type = shipRules(rival).type) {
  const spot = dockSpot(rival, territory);
  if (!spot) return null;
  const ship = { id: rival.nextId++, type, name: shipName(rival), x: spot.x + 0.5, y: spot.y + 0.5, path: [], cargo: {}, job: null };
  rival.transports.push(ship);
  return ship;
}

// Startschiffe (zu Spielbeginn und für Spielstände ohne Schiffe).
export function launchStartShips(rival) {
  const home = islandsOf(rival)[0];
  if (!home) return;
  while (merchants(rival).length < shipRules(rival).start) if (!launch(rival, home)) break;
}

// Kosten eines neuen Schiffs aus dem Vorrat der Insel und der Kasse; null, wenn es nicht reicht.
// Neue Schiffe wie beim Spieler erst mit der Forschung des Schiffstyps (Schiffbau).
const mayBuy = (rival) => {
  const research = rival.data.transportById[shipRules(rival).type].unlock?.research;
  return !research || rival.researched.includes(research);
};

function buyShip(rival, territory) {
  if (!mayBuy(rival)) return null;
  const type = rival.data.transportById[shipRules(rival).type];
  const cost = type.cost || {};
  const stock = rival.stock[territory.id];
  const reserve = rulesOf(rival).coinReserve || 0;
  if (rival.coins - (cost.coins || 0) < reserve) return null;
  if (Object.entries(cost).some(([g, n]) => g !== 'coins' && (stock[g] || 0) < n)) return null;
  const ship = launch(rival, territory);
  if (!ship) return null;
  rival.coins -= cost.coins || 0;
  for (const [g, n] of Object.entries(cost)) if (g !== 'coins') stock[g] -= n;
  return ship;
}

// Schiff für eine Fahrt ab `from`: ein freies Schiff dort, sonst ein neues (bis `max`), sonst das nächste freie.
const merchants = (rival) => rival.transports.filter((s) => !s.guard);

function shipFor(rival, from) {
  const idle = merchants(rival).filter((s) => !s.job);
  const spot = dockSpot(rival, from);
  const here = idle.find((s) => near(s, spot));
  if (here) return here;
  if (merchants(rival).length < shipRules(rival).max) {
    const bought = buyShip(rival, from);
    if (bought) return bought;
  }
  if (!idle.length || !spot) return null;
  return idle.sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y))[0];
}

// Kann eine Fahrt ab `from` jetzt beginnen (freies Schiff oder Geld für ein neues)?
export function canSail(rival, from) {
  if (merchants(rival).some((s) => !s.job)) return true;
  if (merchants(rival).length >= shipRules(rival).max || !mayBuy(rival)) return false;
  const cost = rival.data.transportById[shipRules(rival).type].cost || {};
  const stock = rival.stock[from.id];
  return rival.coins - (cost.coins || 0) >= (rulesOf(rival).coinReserve || 0) && Object.entries(cost).every(([g, n]) => g === 'coins' || (stock[g] || 0) >= n);
}

// Fahrt beginnen. `voyage` = { from, to | settle, goods, coins }; die Ware ist schon bezahlt.
// Gibt false zurück, wenn kein Schiff da ist (dann nichts bezahlen). Ohne Seeweg reist sie unsichtbar.
export function startVoyage(rival, voyage) {
  const from = territoryById(rival, voyage.from);
  const target = territoryById(rival, voyage.settle || voyage.to);
  const ship = shipFor(rival, from);
  if (!ship) return false;
  const v = { id: rival.nextId++, ...voyage, shipId: ship.id, phase: 'pickup' };
  const fromSpot = dockSpot(rival, from);
  const path = near(ship, fromSpot) ? [] : pathTo(rival, ship, fromSpot);
  if (!path) {
    // Kein Seeweg: wie früher unsichtbar mit Fahrzeit.
    rival.ai.voyages.push({ ...voyage, at: rival.time + travelTime(from, target, shipRules(rival).speed || 5.6) });
    return true;
  }
  ship.job = v.id;
  ship.path = path;
  rival.ai.voyages.push(v);
  if (!path.length) board(rival, ship, v);
  return true;
}

// Ware an Bord nehmen und zum Ziel fahren.
function board(rival, ship, v) {
  const target = territoryById(rival, v.settle || v.to);
  v.phase = 'go';
  ship.cargo = { ...v.goods };
  const path = pathTo(rival, ship, dockSpot(rival, target));
  if (path) ship.path = path;
  else {
    // Ziel nicht erreichbar: unsichtbar weiter, Schiff frei.
    ship.cargo = {};
    ship.job = null;
    delete v.shipId;
    delete v.phase;
    v.at = rival.time + travelTime(territoryById(rival, v.from), target, shipRules(rival).speed || 5.6);
  }
}

// Fahrt eines versenkten Schiffs: Beim Abholen geht die Ware zurück an die Ausgangsinsel, sonst ist sie verloren.
export function loseShip(rival, ship) {
  rival.transports.splice(rival.transports.indexOf(ship), 1);
  const v = rival.ai.voyages.find((x) => x.id === ship.job);
  if (!v) return;
  rival.ai.voyages.splice(rival.ai.voyages.indexOf(v), 1);
  if (v.phase === 'pickup') arrive(rival, { ...v, settle: null, to: v.from, coins: 0 }, { refundCoins: v.coins });
}

// Schiffe angreifbar für Piraten: unterwegs (mit Fahrweg), nicht wartend am Hafen.
export const exposedRivalShips = (game) => rivalsOf(game).flatMap((r) => r.transports.filter((s) => s.path.length > 0));

// ---- Kriegsschiffe (Schutz gegen Piraten) ---------------------------------------------------------
// Sobald Piraten unterwegs sind und die Kasse reicht, kauft ein Konkurrent Kriegsschiffe (`warships` in
// data/rivals.json). Preis: Münzen des Schiffs plus die Waren zum Verkaufspreis des Händlers seiner Karte
// (er kauft es fertig, ohne Werft und Kanonengiesserei). Es wartet am Hafen und greift Piraten an, die seinen
// Schiffen oder Häfen nahe kommen. Pulver und Kohle füllt es am Hafen zum Händlerpreis nach.

const warRules = (rival) => rulesOf(rival).warships;
const traderOf = (rival) => rival.world.territories.find((t) => t.trader && !t.offMap && t.map === rival.map && t.owner === 'trader')?.trader;
const priceAtTrader = (rival, good) => traderOf(rival)?.sells[good] ?? null;

export function warshipPrice(rival) {
  const type = rival.data.transportById[warRules(rival).type];
  let price = 0;
  for (const [good, n] of Object.entries(type.cost || {})) {
    const p = good === 'coins' ? 1 : priceAtTrader(rival, good);
    if (p == null) return null;
    price += p * n;
  }
  return price;
}

// Kriegsschiff kaufen, wenn Piraten aktiv sind, die Forschung da ist und viel Geld übrig ist. Gibt das Schiff zurück.
export function buyWarship(rival, piratesActive) {
  const r = warRules(rival);
  if (!r || !piratesActive) return null;
  const type = rival.data.transportById[r.type];
  if (type.unlock?.research && !rival.researched.includes(type.unlock.research)) return null;
  const guards = rival.transports.filter((s) => s.guard).length;
  const own = islandsOf(rival);
  if (guards >= Math.min(r.max, Math.ceil(own.length / r.islandsPerShip))) return null;
  const price = warshipPrice(rival);
  if (price == null || rival.coins < r.richAbove + price) return null;
  const home = own[guards % own.length];
  const ship = launch(rival, home, r.type);
  if (!ship) return null;
  rival.coins -= price;
  ship.guard = { home: home.id, targetId: null, at: 0 };
  resupply(rival, ship);
  return ship;
}

// Pulver und Kohle bis zum Tank, bezahlt zum Händlerpreis.
function resupply(rival, ship) {
  const type = rival.data.transportById[ship.type];
  for (const need of [type.weapon?.ammo, type.fuel]) {
    if (!need) continue;
    const missing = need.tank - Math.floor(ship.cargo[need.good] || 0);
    const price = priceAtTrader(rival, need.good) ?? 0;
    const n = Math.min(missing, Math.floor(Math.max(0, rival.coins - (rulesOf(rival).coinReserve || 0)) / Math.max(1, price)));
    if (n <= 0) continue;
    rival.coins -= n * price;
    ship.cargo[need.good] = (ship.cargo[need.good] || 0) + n;
  }
}

// Wache: Pirat in der Nähe eigener Schiffe oder Häfen verfolgen, sonst zurück zum Hafen und nachfüllen.
function guard(game, rival, ship) {
  const r = warRules(rival);
  if (rival.time < ship.guard.at) return;
  ship.guard.at = rival.time + r.retarget;
  const map = mapAt(rival.world, Math.floor(ship.x), Math.floor(ship.y));
  const watched = [
    ...merchants(rival),
    ...rival.buildings.filter((b) => rival.data.buildingById[b.type].harbor).map((b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })),
  ];
  let target = null;
  let best = Infinity;
  for (const p of game.pirates) {
    if (mapAt(rival.world, Math.floor(p.x), Math.floor(p.y)) !== map) continue;
    if (!watched.some((w) => Math.hypot(w.x - p.x, w.y - p.y) <= r.range)) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < best) [target, best] = [p, d];
  }
  ship.guard.targetId = target?.id ?? null;
  if (target) {
    const weapon = rival.data.transportById[ship.type].weapon;
    if (best <= weapon.range * 0.6) ship.path = [];
    else {
      const { width, height } = worldExtent(rival.world);
      const path = findPath(width, height, passableFor(rival, 'ship'), { x: Math.floor(ship.x), y: Math.floor(ship.y) }, { x: Math.floor(target.x), y: Math.floor(target.y) });
      if (path) ship.path = path;
    }
    return;
  }
  const spot = dockSpot(rival, territoryById(rival, ship.guard.home) || islandsOf(rival)[0]);
  if (near(ship, spot)) {
    ship.path = [];
    resupply(rival, ship);
  } else if (!ship.path.length) ship.path = pathTo(rival, ship, spot) || [];
}

// Ein Schritt: fahren, abholen, ankommen, an einem eigenen Hafen reparieren. Gibt Meldungen zurück.
export function updateRivalShips(game, rival, dt) {
  const news = [];
  const repairRate = game.data.rules.combat?.repairPerSecond || 0;
  for (const ship of [...rival.transports]) {
    if (ship.path.length) {
      move(ship, speedOf(rival, ship) * speedFactor(rival, ship) * dt);
      if (ship.guard) guard(game, rival, ship);
      if (ship.path.length) continue;
    } else if (ship.hull != null && !ship.job && !ship.guard?.targetId) {
      // Liegt frei am Hafen: langsam reparieren.
      ship.hull = Math.min(rival.data.transportById[ship.type].hull, ship.hull + repairRate * dt);
      if (ship.hull >= rival.data.transportById[ship.type].hull) delete ship.hull;
    }
    if (ship.guard) {
      guard(game, rival, ship);
      continue;
    }
    const v = ship.job != null && rival.ai.voyages.find((x) => x.id === ship.job);
    if (!v) {
      ship.job = null;
      continue;
    }
    if (v.phase === 'pickup') {
      board(rival, ship, v);
      continue;
    }
    if (v.trade) {
      // Beim Händler: verkaufen, kaufen und mit dem Gekauften zurück zur Ausgangsinsel.
      const bought = tradeAtTrader(rival, v);
      Object.assign(v, { trade: null, to: v.from, goods: bought });
      board(rival, ship, v);
      continue;
    }
    // Angekommen
    rival.ai.voyages.splice(rival.ai.voyages.indexOf(v), 1);
    ship.cargo = {};
    ship.job = null;
    news.push(...arrive(rival, v));
  }
  return news;
}
