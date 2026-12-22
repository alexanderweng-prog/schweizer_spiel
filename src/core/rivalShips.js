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
import { worldExtent } from './world.js';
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
function launch(rival, territory) {
  const spot = dockSpot(rival, territory);
  if (!spot) return null;
  const type = shipRules(rival).type;
  const ship = { id: rival.nextId++, type, name: shipName(rival), x: spot.x + 0.5, y: spot.y + 0.5, path: [], cargo: {}, job: null };
  rival.transports.push(ship);
  return ship;
}

// Startschiffe (zu Spielbeginn und für Spielstände ohne Schiffe).
export function launchStartShips(rival) {
  const home = islandsOf(rival)[0];
  if (!home) return;
  while (rival.transports.length < shipRules(rival).start) if (!launch(rival, home)) break;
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
function shipFor(rival, from) {
  const idle = rival.transports.filter((s) => !s.job);
  const spot = dockSpot(rival, from);
  const here = idle.find((s) => near(s, spot));
  if (here) return here;
  if (rival.transports.length < shipRules(rival).max) {
    const bought = buyShip(rival, from);
    if (bought) return bought;
  }
  if (!idle.length || !spot) return null;
  return idle.sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y))[0];
}

// Kann eine Fahrt ab `from` jetzt beginnen (freies Schiff oder Geld für ein neues)?
export function canSail(rival, from) {
  if (rival.transports.some((s) => !s.job)) return true;
  if (rival.transports.length >= shipRules(rival).max || !mayBuy(rival)) return false;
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

// Ein Schritt: fahren, abholen, ankommen, an einem eigenen Hafen reparieren. Gibt Meldungen zurück.
export function updateRivalShips(game, rival, dt) {
  const news = [];
  const repairRate = game.data.rules.combat?.repairPerSecond || 0;
  for (const ship of [...rival.transports]) {
    if (ship.path.length) {
      move(ship, speedOf(rival, ship) * speedFactor(rival, ship) * dt);
      if (ship.path.length) continue;
    } else if (ship.hull != null && !ship.job) {
      // Liegt frei am Hafen: langsam reparieren.
      ship.hull = Math.min(rival.data.transportById[ship.type].hull, ship.hull + repairRate * dt);
      if (ship.hull >= rival.data.transportById[ship.type].hull) delete ship.hull;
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
