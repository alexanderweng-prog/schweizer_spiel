// Krieg Schritt 3 (Entscheide Nutzer 31.12.2026): Soldaten, Landung, Kampf auf der Insel, Eroberung.
// Werte in `war.troops` (data/rivals.json).
// - Soldaten sind eine Ware (`soldiers`), ausgebildet in der Kaserne (data/buildings.json), mit Unterhalt je Soldat
//   (src/core/money.js). Schiffe laden sie wie andere Waren.
// - Landung: Ein stehendes Schiff mit Soldaten in `landRange` vor dem beschädigten Hafen (src/core/siege.js) einer
//   feindlichen Insel setzt alle Soldaten an Land. Es beginnt ein Kampf (`game.battles`, gespeichert).
// - Kampf: alle `round` s verliert jede Seite `kill` × Stärke der anderen; Verteidiger sind die Soldaten im Vorrat der
//   Insel und die festen Hafenleute (`harborGuard`), mit `defenseBonus`. Wer übrig bleibt, gewinnt.
// - Eroberung: Gebäude, Bewohner und Vorrat gehen an den Sieger (`transferTerritory`); Betriebe, die der Sieger noch
//   nicht freigeschaltet hat, werden stillgelegt. Verliert der Spieler seine letzte Insel, ist das Spiel verloren
//   (`game.lost`); verliert ein Konkurrent seine letzte, scheidet er aus.
// Besitzer werden als Schlüssel gespeichert: 'player' oder die Kennung des Konkurrenten.
import { distanceToRect } from './footprint.js';
import { isMoving } from './transport.js';
import { isUnlocked } from './progress.js';
import { refresh } from './network.js';
import { atWar } from './war.js';

const troopRules = (game) => game.data.rivals?.war?.troops;
const keyOf = (game, owner) => (owner === game ? 'player' : owner.id);
const ownerByKey = (game, key) => (key === 'player' ? game : (game.rivals || []).find((r) => r.id === key) || null);
const harborOf = (game, owner, territoryId) => owner.buildings.find((b) => b.territoryId === territoryId && game.data.buildingById[b.type].harbor);

// Besitzer einer Insel (Spieler, Konkurrent oder null).
export function islandOwner(game, territoryId) {
  for (const owner of [game, ...(game.rivals || [])]) if (harborOf(game, owner, territoryId)) return owner;
  return null;
}

const enemies = (game, a, b) => (a === game ? atWar(b) : b === game && atWar(a));
const ownIslands = (game, owner) => [...new Set(owner.buildings.filter((b) => game.data.buildingById[b.type].harbor).map((b) => b.territoryId))];

// Kann dieses Schiff (des Besitzers `owner`) hier landen? Gibt { ok, territory, harbor, defender } oder einen Grund.
export function landingStatus(game, owner, ship) {
  const r = troopRules(game);
  if (!r) return { ok: false, reason: 'Kein Krieg in diesem Spiel' };
  if ((ship.cargo?.soldiers || 0) < 1) return { ok: false, reason: 'Keine Soldaten an Bord' };
  if (isMoving(ship)) return { ok: false, reason: 'Das Schiff fährt noch' };
  for (const defender of [game, ...(game.rivals || [])]) {
    if (defender === owner || !enemies(game, owner, defender)) continue;
    for (const harbor of defender.buildings) {
      if (!game.data.buildingById[harbor.type].harbor) continue;
      if (distanceToRect(ship.x - 0.5, ship.y - 0.5, harbor.x, harbor.y, harbor.w, harbor.h) > r.landRange) continue;
      const territory = game.world.territories.find((t) => t.id === harbor.territoryId);
      if (!harbor.wrecked) return { ok: false, reason: `Der Hafen von ${territory.name} muss zuerst beschädigt sein` };
      return { ok: true, territory, harbor, defender };
    }
  }
  return { ok: false, reason: 'Kein beschädigter feindlicher Hafen in der Nähe' };
}

// Verteidiger einer Insel: Soldaten im Vorrat und die festen Hafenleute.
export function defendersOf(game, battle) {
  return (game.stock[battle.territoryId]?.soldiers || 0) + battle.guards;
}

// Soldaten an Land setzen: neuer Kampf oder Verstärkung eines laufenden.
export function landTroops(game, owner, ship) {
  const status = landingStatus(game, owner, ship);
  if (!status.ok) return status;
  const n = Math.floor(ship.cargo.soldiers);
  ship.cargo.soldiers -= n;
  if (!ship.cargo.soldiers) delete ship.cargo.soldiers;
  game.battles ??= [];
  const attacker = keyOf(game, owner);
  let battle = game.battles.find((b) => b.territoryId === status.territory.id);
  if (battle && battle.attacker !== attacker) return { ok: false, reason: 'Dort kämpft gerade jemand anderes' };
  if (!battle) {
    battle = { id: game.nextId++, territoryId: status.territory.id, attacker, defender: keyOf(game, status.defender), attackers: 0, guards: troopRules(game).harborGuard, nextRound: game.time + troopRules(game).round };
    game.battles.push(battle);
  }
  battle.attackers += n;
  return { ok: true, battle, landed: n };
}

// Eine Insel wechselt den Besitzer: Gebäude (mit Bewohnern), Karren, Ereignisse; der Vorrat ist je Gebiet geteilt.
export function transferTerritory(game, from, to, territory) {
  const moved = from.buildings.filter((b) => b.territoryId === territory.id);
  from.buildings = from.buildings.filter((b) => b.territoryId !== territory.id);
  for (const b of moved) {
    const type = game.data.buildingById[b.type];
    // Betriebe, die der Sieger noch nicht hat, stehen still (Wohnhäuser und Hafen nicht).
    if (type.production && !isUnlocked(to, type)) b.paused = true;
    b.alertAt = 0;
    to.buildings.push(b);
  }
  if (from.carts) from.carts = from.carts.filter((c) => c.territoryId !== territory.id);
  if (from.events) from.events = from.events.filter((ev) => !moved.some((b) => b.id === ev.buildingId));
  if (to === game) {
    territory.owner = null;
    from.discovered = from.discovered.filter((id) => id !== territory.id);
  } else {
    territory.owner = to.id;
    if (!to.discovered.includes(territory.id)) to.discovered.push(territory.id);
  }
  if (!game.discovered.includes(territory.id) && to === game) game.discovered.push(territory.id);
  // Konkurrent: Fahrten und Wachen mit dieser Insel als Heimat aufräumen.
  for (const owner of [from, to]) {
    if (owner === game || !owner.ai) continue;
    owner.ai.voyages = (owner.ai.voyages || []).filter((v) => owner === to || (v.from !== territory.id && v.to !== territory.id));
    const home = ownIslands(game, owner)[0];
    for (const s of owner.transports) if (s.guard?.home === territory.id && owner === from) s.guard.home = home || null;
  }
  refresh(from);
  refresh(to);
  return moved.length;
}

// Ein Konkurrent ohne Insel scheidet aus; der Spieler ohne Insel hat verloren.
function checkDefeat(game, owner, reports) {
  if (ownIslands(game, owner).length) return;
  if (owner === game) {
    game.lost = true;
    reports.push({ kind: 'gameLost' });
    return;
  }
  game.rivals.splice(game.rivals.indexOf(owner), 1);
  reports.push({ kind: 'rivalDefeated', rival: owner });
}

// Ein Schritt aller Kämpfe. Gibt Meldungen zurück: landingFailed, landingRepelled, islandConquered, islandLost, gameLost, rivalDefeated.
export function updateBattles(game, dt) {
  const r = troopRules(game);
  if (!r || !game.battles?.length) return [];
  const reports = [];
  for (const battle of [...game.battles]) {
    if (game.time < battle.nextRound) continue;
    battle.nextRound = game.time + r.round;
    const attacker = ownerByKey(game, battle.attacker);
    const defender = ownerByKey(game, battle.defender);
    const territory = game.world.territories.find((t) => t.id === battle.territoryId);
    const done = () => game.battles.splice(game.battles.indexOf(battle), 1);
    // Besitzer weg oder Frieden: Der Kampf endet, die gelandeten Soldaten gehen verloren.
    if (!attacker || !defender || islandOwner(game, territory.id) !== defender || !enemies(game, attacker, defender)) {
      done();
      continue;
    }
    const stock = (game.stock[territory.id] ??= {});
    // Beide Seiten treffen gleichzeitig, jede verliert mindestens einen.
    const attackLoss = Math.max(1, defendersOf(game, battle) * r.kill * r.defenseBonus);
    let defenseLoss = Math.max(1, battle.attackers * r.kill);
    battle.attackers = Math.max(0, battle.attackers - attackLoss);
    // Zuerst fallen Soldaten im Vorrat, dann die Hafenleute.
    const fromStock = Math.min(stock.soldiers || 0, defenseLoss);
    stock.soldiers = (stock.soldiers || 0) - fromStock;
    if (stock.soldiers < 0.01) delete stock.soldiers;
    defenseLoss -= fromStock;
    battle.guards = Math.max(0, battle.guards - defenseLoss);
    const involved = attacker === game || defender === game;
    if (battle.attackers < 0.5) {
      done();
      if (involved) reports.push({ kind: attacker === game ? 'landingFailed' : 'landingRepelled', territory, rival: attacker === game ? defender : attacker });
      continue;
    }
    if (defendersOf(game, battle) > 0.01) continue;
    done();
    transferTerritory(game, defender, attacker, territory);
    stock.soldiers = (stock.soldiers || 0) + Math.floor(battle.attackers);
    if (involved) reports.push({ kind: attacker === game ? 'islandConquered' : 'islandLost', territory, rival: attacker === game ? defender : attacker });
    checkDefeat(game, defender, reports);
  }
  return reports;
}
