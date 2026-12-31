// Seegefechte: Schiffe mit `weapon` (data/transports.json) schiessen selbst auf Gegner in Reichweite.
// Rumpf (`hull`) sinkt bei Treffern; bei 0 sinkt das Schiff, seine Ladung treibt als Treibgut im Meer
// und kann von Schiffen des Spielers aufgenommen werden. An einer eigenen Werft werden Schiffe repariert.
// Werte in `combat` (data/rules.json). Treibgut: { id, x, y, goods, until }
import { freeSpace } from './trade.js';
import { onSeaMap, sendTransport } from './transport.js';
import { exposedShips } from './pirates.js';
import { shipyardNear } from './fleet.js';
import { loseShip } from './rivalShips.js';
import { enemiesOfRival, enemyById, enemyShips } from './war.js';
import { buildingTarget, hitBuilding, updateSiege } from './siege.js';
import { updateBattles } from './conquest.js';

const typeOf = (game, t) => game.data.transportById[t.type];
const rules = (game) => game.data.rules.combat;

// Rumpf jetzt und voll. Ohne Eintrag ist der Rumpf unbeschädigt.
export const hullOf = (game, t) => t.hull ?? typeOf(game, t).hull;
export const maxHull = (game, t) => typeOf(game, t).hull;

const SHOT_SECONDS = 0.4;

function nearestInRange(shooter, targets, range) {
  let best = null;
  let bestDistance = range;
  for (const t of targets) {
    const d = Math.hypot(t.x - shooter.x, t.y - shooter.y);
    if (d <= bestDistance) [best, bestDistance] = [t, d];
  }
  return best;
}

function dropFlotsam(game, ship) {
  const goods = Object.fromEntries(Object.entries(ship.cargo || {}).filter(([, n]) => n >= 1).map(([id, n]) => [id, Math.floor(n)]));
  if (!Object.keys(goods).length) return;
  game.flotsam.push({ id: game.nextId++, x: ship.x, y: ship.y, goods, until: game.time + rules(game).flotsamSeconds });
}

// Kriegsschiff verfolgt ein Piratenschiff oder ein Schiff eines Konkurrenten im Krieg (Befehl per Rechtsklick).
export function chasePirate(game, transport, pirate) {
  if (!typeOf(game, transport).weapon) return { ok: false, reason: `${transport.name} hat keine Kanonen` };
  transport.chaseId = pirate.id;
  transport.supplying = false;
  transport.routeId = null;
  return sendTransport(game, transport, Math.floor(pirate.x), Math.floor(pirate.y));
}

function updateChases(game) {
  for (const t of game.transports) {
    if (t.chaseId == null || t.supplying) continue;
    const pirate = enemyById(game, t.chaseId);
    if (!pirate) {
      t.chaseId = null;
      continue;
    }
    if (game.time >= (t.chaseAt || 0)) {
      t.chaseAt = game.time + game.data.rules.pirates.retarget;
      if (Math.hypot(pirate.x - t.x, pirate.y - t.y) > typeOf(game, t).weapon.range * 0.6) {
        sendTransport(game, t, Math.floor(pirate.x), Math.floor(pirate.y));
      } else t.path = [];
    }
  }
}

// Munition (`weapon.ammo`): Jede Einheit der Ware an Bord reicht für `shotsPerUnit` Schüsse; `shots` = Rest der
// zuletzt angebrochenen Einheit. Ohne Munition schiesst das Schiff nicht. Piratenschiffe haben keine `ammo`-Angabe.
export const shotsLeft = (game, t) => {
  const ammo = typeOf(game, t).weapon?.ammo;
  if (!ammo) return Infinity;
  return Math.floor(t.cargo?.[ammo.good] || 0) * ammo.shotsPerUnit + (t.shots || 0);
};

function takeShot(shooter, weapon) {
  const ammo = weapon.ammo;
  if (!ammo) return true;
  if (!(shooter.shots > 0)) {
    if ((shooter.cargo[ammo.good] || 0) < 1) return false;
    shooter.cargo[ammo.good] -= 1;
    if (!shooter.cargo[ammo.good]) delete shooter.cargo[ammo.good];
    shooter.shots = ammo.shotsPerUnit;
  }
  shooter.shots -= 1;
  return true;
}

// Ein Schuss pro Nachladezeit auf den nächsten Gegner in Reichweite. Ohne Schiff in Reichweite beschiessen
// Kriegsschiffe (`owner` = Spieler oder Konkurrent) im Krieg Gebäude der Gegenseite (src/core/siege.js).
function fire(game, shooter, targets, dt, reports, owner = null) {
  const weapon = typeOf(game, shooter).weapon;
  if (!weapon) return;
  shooter.reload = Math.max(0, (shooter.reload || 0) - dt);
  if (shooter.reload > 0) return;
  const target = nearestInRange(shooter, targets, weapon.range);
  if (!target) {
    const site = owner && buildingTarget(game, owner, shooter, weapon.range);
    if (site && takeShot(shooter, weapon)) shell(game, shooter, site, weapon, reports);
    return;
  }
  if (!takeShot(shooter, weapon)) return;
  shooter.reload = weapon.reload;
  target.hull = hullOf(game, target) - weapon.damage;
  target.lastHitByPlayer = game.transports.includes(shooter);
  game.shots.push({ from: { x: shooter.x, y: shooter.y }, to: { x: target.x, y: target.y }, until: game.time + SHOT_SECONDS });
  // Konkurrenten merken sich, wo ihre Schiffe angegriffen wurden (dort bauen sie Küstengeschütze, src/core/rivalAi.js).
  if (game.pirates.includes(shooter)) {
    const victim = (game.rivals || []).find((r) => r.transports.includes(target));
    if (victim?.ai) {
      const spots = (victim.ai.pirateSpots ||= []);
      spots.push({ x: target.x, y: target.y, at: game.time });
      if (spots.length > 20) spots.shift();
    }
  }
  if (!game.transports.includes(shooter) && game.transports.includes(target) && game.time >= (target.alertAt || 0)) {
    target.alertAt = game.time + rules(game).alertInterval;
    const rival = (game.rivals || []).find((r) => r.transports.includes(shooter)) || null;
    reports.push({ kind: 'attacked', transport: target, pirate: shooter, rival });
  }
}

// Schuss eines Schiffs auf ein Gebäude.
function shell(game, shooter, { owner, b }, weapon, reports) {
  shooter.reload = weapon.reload;
  game.shots.push({ from: { x: shooter.x, y: shooter.y }, to: { x: b.x + b.w / 2, y: b.y + b.h / 2 }, until: game.time + SHOT_SECONDS });
  const news = hitBuilding(game, owner, b, weapon.damage);
  if (news) reports.push(news);
  // Eigene Insel unter Beschuss: Meldung höchstens alle `alertInterval` s je Gebäude.
  if (owner === game && !news && game.time >= (b.alertAt || 0)) {
    b.alertAt = game.time + rules(game).alertInterval;
    reports.push({ kind: 'buildingAttacked', building: b, rival: (game.rivals || []).find((r) => r.transports.includes(shooter)) || null });
  }
}

// Verteidigungsgebäude (`weapon` in data/buildings.json: Hafen, Küstenkanone, Geschützbatterie) schiessen von der Mitte
// des Gebäudes auf Piraten in Reichweite. Munition kommt aus dem Inselvorrat; ohne Pulver schweigen sie.
// Inseln selbst werden nicht angegriffen. Gilt auch für die Häfen der Konkurrenten (aus deren Vorrat).
export function landShotsLeft(owner, b) {
  const ammo = owner.data.buildingById[b.type].weapon?.ammo;
  if (!ammo) return Infinity;
  return Math.floor(owner.stock[b.territoryId]?.[ammo.good] || 0) * ammo.shotsPerUnit + (b.shots || 0);
}

// Ziel eines Geschützes: zuerst Piraten, die gerade ein Schiff jagen, unter ihnen der am stärksten beschädigte
// (so sinkt er schneller); sonst der nächste in Reichweite.
function gunTarget(from, pirates, range) {
  const inRange = pirates.filter((p) => Math.hypot(p.x - from.x, p.y - from.y) <= range);
  if (!inRange.length) return null;
  const rank = (p) => (p.targetId != null ? 0 : 1e6) + (p.hull ?? 1e5) + Math.hypot(p.x - from.x, p.y - from.y) * 0.01;
  return inRange.reduce((best, p) => (rank(p) < rank(best) ? p : best));
}

// Ziele: Piraten, im Krieg auch die Schiffe der anderen Seite.
function fireFromLand(game, owner, dt, reports) {
  const isPlayer = owner === game;
  for (const b of owner.buildings) {
    const weapon = owner.data.buildingById[b.type].weapon;
    if (!weapon || b.site || b.paused || b.wrecked || b.connected === false) continue;
    b.reload = Math.max(0, (b.reload || 0) - dt);
    if (b.reload > 0) continue;
    const from = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const target = gunTarget(from, isPlayer ? enemyShips(game) : enemiesOfRival(game, owner), weapon.range);
    if (!target) continue;
    const ammo = weapon.ammo;
    if (ammo && !(b.shots > 0)) {
      const stock = owner.stock[b.territoryId];
      if (!stock || (stock[ammo.good] || 0) < 1) continue;
      stock[ammo.good] -= 1;
      b.shots = ammo.shotsPerUnit;
    }
    if (ammo) b.shots -= 1;
    b.reload = weapon.reload;
    target.hull = hullOf(game, target) - weapon.damage;
    target.lastHitByPlayer = isPlayer;
    game.shots.push({ from, to: { x: target.x, y: target.y }, until: game.time + SHOT_SECONDS });
    if (isPlayer && game.time >= (b.alertAt || 0)) {
      b.alertAt = game.time + rules(game).alertInterval;
      reports.push({ kind: 'coastFire', building: b, pirate: target });
    }
  }
}

function sinkWrecks(game, reports) {
  for (const t of [...game.transports]) {
    if (hullOf(game, t) > 0) continue;
    dropFlotsam(game, t);
    game.transports.splice(game.transports.indexOf(t), 1);
    const route = t.routeId != null && game.routes.find((r) => r.id === t.routeId);
    t.routeId = null; // aus der Handelsroute nehmen
    for (const other of game.transports) if (other.escortId === t.id) other.escortId = null;
    for (const p of game.pirates) if (p.targetId === t.id) p.targetId = null;
    reports.push({ kind: 'sunk', transport: t, route: route || null });
  }
  // Schiffe der Konkurrenten: Ladung wird Treibgut, Fahrt fällt aus.
  for (const rival of game.rivals || []) {
    for (const t of [...rival.transports]) {
      if (hullOf(game, t) > 0) continue;
      dropFlotsam(game, t);
      loseShip(rival, t);
      for (const p of game.pirates) if (p.targetId === t.id) p.targetId = null;
      reports.push({ kind: 'rivalSunk', transport: t, rival, byPlayer: !!t.lastHitByPlayer });
    }
  }
  for (const p of [...game.pirates]) {
    if (p.hull > 0) continue;
    dropFlotsam(game, p);
    game.pirates.splice(game.pirates.indexOf(p), 1);
    // Hat der Pirat ein Schiff eines Konkurrenten gejagt, dankt dieser (Ansehen steigt).
    const victim = p.lastHitByPlayer && (game.rivals || []).find((r) => r.transports.some((s) => s.id === p.targetId));
    if (victim) {
      victim.reputation = Math.min(100, victim.reputation + (game.data.rivals.trade.helpBonus || 0));
      reports.push({ kind: 'rivalHelped', rival: victim });
    }
    for (const t of game.transports) if (t.chaseId === p.id) t.chaseId = null;
    reports.push({ kind: 'pirateSunk', pirate: p });
  }
}

// Schiffe an einer eigenen Werft werden repariert (nicht im Hafen).
function repair(game, dt) {
  for (const t of onSeaMap(game)) {
    if (t.hull == null || !shipyardNear(game, t)) continue;
    t.hull = Math.min(maxHull(game, t), t.hull + rules(game).repairPerSecond * dt);
    if (t.hull >= maxHull(game, t)) delete t.hull;
  }
}

// Schiffe des Spielers sammeln Treibgut in ihrer Nähe auf, soweit Platz ist. Treibgut vergeht nach einiger Zeit.
function collectFlotsam(game, reports) {
  for (const f of [...game.flotsam]) {
    for (const t of onSeaMap(game)) {
      if (Math.hypot(t.x - f.x, t.y - f.y) > rules(game).pickupRange) continue;
      const taken = {};
      for (const [id, n] of Object.entries(f.goods)) {
        const move = Math.min(n, freeSpace(game, t));
        if (move <= 0) continue;
        t.cargo[id] = (t.cargo[id] || 0) + move;
        f.goods[id] -= move;
        taken[id] = move;
        if (!f.goods[id]) delete f.goods[id];
      }
      if (Object.keys(taken).length) reports.push({ kind: 'collected', transport: t, goods: taken });
    }
    if (!Object.keys(f.goods).length || game.time >= f.until) game.flotsam.splice(game.flotsam.indexOf(f), 1);
  }
}

// Ein Simulationsschritt. Gibt Meldungen zurück: attacked, sunk, pirateSunk, collected.
export function updateCombat(game, dt) {
  const reports = [];
  game.shots = game.shots.filter((s) => s.until > game.time);
  updateChases(game);
  const exposed = exposedShips(game);
  // Gegner: Piraten, im Krieg (src/core/war.js) auch die Schiffe der anderen Seite.
  const enemies = enemyShips(game);
  for (const t of onSeaMap(game)) fire(game, t, enemies, dt, reports, game);
  // Kriegsschiffe der Konkurrenten schiessen auf Piraten und im Krieg auf die Schiffe des Spielers.
  for (const rival of game.rivals || []) for (const t of rival.transports) if (t.guard) fire(game, t, enemiesOfRival(game, rival), dt, reports, rival);
  fireFromLand(game, game, dt, reports);
  for (const rival of game.rivals || []) fireFromLand(game, rival, dt, reports);
  for (const p of game.pirates) fire(game, p, exposed, dt, reports);
  sinkWrecks(game, reports);
  repair(game, dt);
  reports.push(...updateSiege(game, dt));
  reports.push(...updateBattles(game, dt));
  collectFlotsam(game, reports);
  return reports;
}
