// Sichtbare Schiffe der Konkurrenten (Wunsch Nutzer): Warenausgleich zwischen ihren Inseln und Besiedlungsfahrten
// fahren mit echten Schiffen über die Seekarte. Werte in `ships` (data/rivals.json).
// Schiff: { id, type, name, x, y, path, cargo, hull?, job } — `job` = Kennung der Fahrt in `ai.voyages`.
// Fahrt: { id, shipId, phase: 'pickup' | 'go', from, to | settle, goods, coins, trade? }. Mit `trade: { buy }` geht
// sie zum Händler: Ladung verkaufen, `buy` kaufen, zurück zur Ausgangsinsel. Beim Abholen fährt ein freies
// Schiff zuerst leer zur Ausgangsinsel; die Ware (schon vom Vorrat abgezogen) kommt erst dort an Bord.
// Ohne Seeweg reist eine Fahrt wie früher unsichtbar mit Fahrzeit (`at`).
// Neue Schiffe baut der Konkurrent wie der Spieler in einer Werft (Material, Bauzeit; `orderShips`).
import { findPath, nearestPassable } from './pathfinding.js';
import { move, passableFor, shipName, speedOf } from './transport.js';
import { speedFactor } from './events.js';
import { mapAt, worldExtent } from './world.js';
import { missingFor } from './game.js';
import { orderTransport, transportLock, updateShipyards } from './shipyard.js';
import { isAllied } from './treaty.js';
import { atWar, enemiesOfRival } from './war.js';
import { landTroops } from './conquest.js';
import { arrive, islandsOf, rulesOf, rivalsOf, tradeAtTrader, travelTime } from './rivals.js';

const shipRules = (rival) => rulesOf(rival).ships || { types: ['small_merchant'], start: 1, max: 3 };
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
  // Zwischen zwei Karten gibt es keinen Seeweg; ohne diese Prüfung durchsucht die Wegsuche das ganze Meer (Ruckeln).
  if (mapAt(rival.world, from.x, from.y) !== mapAt(rival.world, spot.x, spot.y)) return null;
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
function launch(rival, territory, type = shipRules(rival).types.at(-1)) {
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

// Handelsschiffe (ohne Kriegsschiffe).
const merchants = (rival) => rival.transports.filter((s) => !s.guard);

// Schiff für eine Fahrt ab `from`: ein freies Schiff dort, sonst das nächste freie.
function shipFor(rival, from) {
  const idle = merchants(rival).filter((s) => !s.job);
  const spot = dockSpot(rival, from);
  const here = idle.find((s) => near(s, spot));
  if (here) return here;
  if (!idle.length || !spot) return null;
  return idle.sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y))[0];
}

// Kann eine Fahrt jetzt beginnen (freies Handelsschiff)?
export const canSail = (rival) => merchants(rival).some((s) => !s.job);

// Grösster freier Laderaum eines freien Handelsschiffs.
export const freeCapacity = (rival) => Math.max(0, ...merchants(rival).filter((s) => !s.job).map((s) => rival.data.transportById[s.type].capacity));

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

// ---- Werft und Kriegsschiffe -------------------------------------------------------------------------
// Neue Schiffe entstehen in einer Werft des Konkurrenten, aus dem Vorrat ihrer Insel (wie beim Spieler).
// Handelsschiffe: wenn alle unterwegs sind, bis `ships.max`; gebaut wird der grösste erforschte Typ aus
// `ships.types`, dessen Material da ist. Kriegsschiffe (`warships`): sobald Piraten aktiv sind, die Forschung da
// ist und die Kasse über `richAbove` liegt, je `islandsPerShip` Inseln eins, höchstens `max`. Kanonen, Pulver und
// Kohle kommen aus dem eigenen Vorrat (selbst hergestellt oder beim Händler gekauft). Das Kriegsschiff wartet am
// Hafen und greift Piraten an, die seinen Schiffen oder Häfen nahe kommen; am Hafen füllt es Pulver und Kohle nach.

const warRules = (rival) => rulesOf(rival).warships;
const typeOf = (rival, b) => rival.data.buildingById[b.type];
export const shipyardsOf = (rival) => rival.buildings.filter((b) => typeOf(rival, b).shipyard && !b.site);
const ordered = (rival, pred) => rival.buildings.filter((b) => b.order && pred(rival.data.transportById[b.order.type])).length;

// Will er (noch) ein Kriegsschiff?
export function wantsWarship(rival, piratesActive) {
  const r = warRules(rival);
  if (!r || !piratesActive || rival.coins < r.richAbove) return false;
  if (transportLock(rival, rival.data.transportById[r.type])) return false;
  const guards = rival.transports.filter((s) => s.guard).length + ordered(rival, (t) => t.weapon);
  return guards < Math.min(r.max, Math.ceil(islandsOf(rival).length / r.islandsPerShip));
}

// Braucht er ein weiteres Handelsschiff (alle unterwegs, unter der Höchstzahl)?
export function wantsMerchant(rival) {
  const count = merchants(rival).length + ordered(rival, (t) => !t.weapon);
  // Höchstzahl: `max`, mit vielen Inseln eins je Insel (sonst reichen die Schiffe nicht für den Warenausgleich).
  const max = Math.max(shipRules(rival).max, islandsOf(rival).length);
  return count < max && !canSail(rival);
}

// Typ des nächsten Handelsschiffs: der erste erforschte aus der Liste (grösste zuerst), sonst null.
const merchantType = (rival) => shipRules(rival).types.map((id) => rival.data.transportById[id]).find((t) => !transportLock(rival, t)) || null;

// Waren, die er für Schiffe braucht (für Einkauf und Herstellung): Baukosten und Nachschub der Kriegsschiffe.
export function shipGoods(rival, piratesActive) {
  const goods = new Set();
  const add = (cost) => Object.keys(cost || {}).forEach((g) => g !== 'coins' && goods.add(g));
  if (!shipyardsOf(rival).length) return [];
  if (wantsMerchant(rival)) add(merchantType(rival)?.cost);
  const war = warRules(rival) && rival.data.transportById[warRules(rival).type];
  if (war && (wantsWarship(rival, piratesActive) || rival.transports.some((s) => s.guard))) {
    if (wantsWarship(rival, piratesActive)) add(war.cost);
    for (const need of [war.weapon?.ammo, war.fuel]) if (need) goods.add(need.good);
  }
  return [...goods];
}

// Aufträge an freie Werften vergeben. Gibt die Zahl der Aufträge zurück.
export function orderShips(rival, piratesActive) {
  let n = 0;
  const reserve = rulesOf(rival).coinReserve || 0;
  for (const yard of shipyardsOf(rival)) {
    if (yard.order || yard.paused) continue;
    const stock = rival.stock[yard.territoryId];
    const fits = (type) => type && rival.coins - (type.cost.coins || 0) >= reserve && !Object.keys(missingFor(rival, stock, type.cost)).length;
    const war = warRules(rival) && rival.data.transportById[warRules(rival).type];
    let type = null;
    if (wantsWarship(rival, piratesActive)) type = fits(war) ? war : null;
    else if (wantsMerchant(rival)) {
      // Den grössten erforschten Typ, dessen Material da ist (sonst warten, bis es reicht).
      type = shipRules(rival).types.map((id) => rival.data.transportById[id]).find((t) => !transportLock(rival, t) && fits(t)) || null;
    }
    if (type && orderTransport(rival, yard, type.id).ok) n++;
  }
  return n;
}

// Fertige Schiffe der Werften: Handelsschiffe sind frei, Kriegsschiffe bewachen den Hafen der Werftinsel.
export function finishShips(rival, dt) {
  for (const ship of updateShipyards(rival, dt)) {
    ship.job = null;
    const yard = rival.buildings.find((b) => typeOf(rival, b).shipyard && Math.hypot(b.x + b.w / 2 - ship.x, b.y + b.h / 2 - ship.y) < 12);
    if (rival.data.transportById[ship.type].weapon) {
      ship.guard = { home: yard?.territoryId || islandsOf(rival)[0].id, targetId: null, at: 0 };
      resupply(rival, ship);
    }
  }
}

// Pulver und Kohle bis zum Tank, aus dem Vorrat der Heimatinsel des Schiffs.
function resupply(rival, ship) {
  const type = rival.data.transportById[ship.type];
  const stock = rival.stock[ship.guard.home];
  if (!stock) return;
  // Im Krieg Soldaten mitnehmen (bis `troops.carry`, `keepHome` bleiben zur Verteidigung).
  const troops = rulesOf(rival).war?.troops;
  if (troops && atWar(rival)) {
    const n = Math.min(troops.carry - Math.floor(ship.cargo.soldiers || 0), Math.floor((stock.soldiers || 0) - troops.keepHome));
    if (n > 0) {
      stock.soldiers -= n;
      ship.cargo.soldiers = (ship.cargo.soldiers || 0) + n;
    }
  }
  for (const need of [type.weapon?.ammo, type.fuel]) {
    if (!need) continue;
    const n = Math.min(need.tank - Math.floor(ship.cargo[need.good] || 0), Math.floor(stock[need.good] || 0));
    if (n <= 0) continue;
    stock[need.good] -= n;
    ship.cargo[need.good] = (ship.cargo[need.good] || 0) + n;
  }
}

// Überfall im Krieg: Wasserkachel vor dem nächsten unbeschädigten Geschütz oder Hafen des Spielers auf derselben
// Karte, höchstens `siege.raidRange` Kacheln vom Heimathafen des Schiffs. Nicht mit wenig Rumpf (`raidHull`) oder
// ohne Pulver; dann kehrt es zum Hafen zurück (Nachfüllen, Reparatur).
function raidSpot(game, rival, ship) {
  const r = rulesOf(rival).war?.siege;
  if (!r || !atWar(rival)) return null;
  const type = rival.data.transportById[ship.type];
  if ((ship.hull ?? type.hull) < type.hull * r.raidHull) return null;
  const ammo = type.weapon?.ammo;
  if (ammo && (ship.cargo[ammo.good] || 0) < 1 && !(ship.shots > 0)) return null;
  const map = mapAt(rival.world, Math.floor(ship.x), Math.floor(ship.y));
  const home = harborOf(rival, territoryById(rival, ship.guard.home) || islandsOf(rival)[0]);
  if (!home) return null;
  // Mit genug Soldaten an Bord ist ein beschädigter Hafen das Ziel (Landung, src/core/conquest.js).
  const troops = rulesOf(rival).war?.troops;
  const landing = troops && (ship.cargo.soldiers || 0) >= troops.minLanding;
  const wanted = (b) => (landing && b.wrecked && game.data.buildingById[b.type].harbor) || !b.wrecked;
  const cached = ship.guard.raid && game.buildings.find((b) => b.id === ship.guard.raid.buildingId);
  if (cached && wanted(cached)) return ship.guard.raid;
  let best = null;
  let bestDistance = Infinity;
  for (const b of game.buildings) {
    const t = game.data.buildingById[b.type];
    if (!(t.harbor || t.weapon) || b.site || !wanted(b)) continue;
    if (mapAt(rival.world, b.x, b.y) !== map || Math.hypot(b.x - home.x, b.y - home.y) > r.raidRange) continue;
    const d = Math.hypot(b.x - ship.x, b.y - ship.y) - (landing && b.wrecked ? 1e5 : 0);
    if (d < bestDistance) [best, bestDistance] = [b, d];
  }
  ship.guard.raid = null;
  if (!best) return null;
  const spot = nearestPassable(passableFor(rival, 'ship'), Math.floor(best.x + best.w / 2), Math.floor(best.y + best.h / 2), 6);
  if (spot) ship.guard.raid = { buildingId: best.id, x: spot.x, y: spot.y };
  return ship.guard.raid;
}

// Wache: Pirat in der Nähe eigener Schiffe oder Häfen verfolgen, sonst zurück zum Hafen und nachfüllen.
function guard(game, rival, ship) {
  const r = warRules(rival);
  if (rival.time < ship.guard.at) return;
  ship.guard.at = rival.time + r.retarget;
  const map = mapAt(rival.world, Math.floor(ship.x), Math.floor(ship.y));
  // Im Bündnis schützt es auch die Schiffe des Spielers.
  const watched = [
    ...merchants(rival),
    ...(isAllied(rival) ? game.transports : []),
    ...rival.buildings.filter((b) => rival.data.buildingById[b.type].harbor).map((b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })),
  ];
  let target = null;
  let best = Infinity;
  // Im Krieg jagt es auch Schiffe des Spielers, die seinen Schiffen oder Häfen nahe kommen oder ihm selbst bis `huntRange`.
  const hunt = atWar(rival) ? rulesOf(rival).war?.huntRange || 0 : 0;
  for (const p of enemiesOfRival(game, rival)) {
    if (mapAt(rival.world, Math.floor(p.x), Math.floor(p.y)) !== map) continue;
    const own = Math.hypot(p.x - ship.x, p.y - ship.y) <= hunt && !game.pirates.includes(p);
    if (!own && !watched.some((w) => Math.hypot(w.x - p.x, w.y - p.y) <= r.range)) continue;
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
  // Im Krieg (src/core/siege.js): Überfall auf Geschütze und Hafen der nächsten Insel des Spielers.
  const raid = raidSpot(game, rival, ship);
  if (raid) {
    if (Math.hypot(ship.x - (raid.x + 0.5), ship.y - (raid.y + 0.5)) > 1) {
      if (!ship.path.length) ship.path = pathTo(rival, ship, raid) || [];
    } else {
      ship.path = [];
      if (landTroops(game, rival, ship).ok) ship.guard.raid = null; // Soldaten an Land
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
