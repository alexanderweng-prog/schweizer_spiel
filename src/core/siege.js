// Krieg Schritt 2 (Entscheide Nutzer 31.12.2026): Kriegsschiffe beschiessen im Krieg Gebäude der Gegenseite in
// Schussweite, zuerst Geschütze, dann den Hafen, sonst das nächste. Werte in `war.siege` (data/rivals.json).
// - Lebenspunkte: `hitPoints` in data/buildings.json, sonst `base` + `perTile` × Fläche.
// - Schaden am Gebäude: `b.damage`, `b.hitAt` (letzter Treffer). Erreicht der Schaden die Lebenspunkte, ist es
//   beschädigt (`b.wrecked`): es steht still (Betrieb, Wohnhaus ohne Steuern und Arbeitskräfte, Geschütz schweigt,
//   Hafen und Anlegestelle laden nicht, Werft repariert nicht). Zerstört wird nichts.
// - Reparatur von selbst: `repairDelay` s nach dem letzten Treffer `repairPerSecond` Punkte je Sekunde; beschädigt
//   bleibt es, bis es ganz repariert ist. Kostet nichts.
import { distanceToRect } from './footprint.js';
import { atWar, rivalsAtWar } from './war.js';

const siegeRules = (game) => game.data.rivals?.war?.siege;

export function hitPointsOf(game, b) {
  const type = game.data.buildingById[b.type];
  const r = siegeRules(game);
  return type.hitPoints ?? (r ? r.base + r.perTile * b.w * b.h : 100);
}

export const isWrecked = (b) => !!b?.wrecked;

// Gebäude, die ein Schiff dieses Besitzers beschiessen darf: der Spieler die der Konkurrenten im Krieg, ein
// Konkurrent im Krieg die des Spielers. Liefert [{ owner, b }].
function targetOwners(game, shooterOwner) {
  if (shooterOwner === game) return rivalsAtWar(game);
  return atWar(shooterOwner) ? [game] : [];
}

// Ziel in Schussweite: zuerst Gebäude mit Waffe, dann Hafen, dann das nächste. Baustellen und beschädigte nicht.
export function buildingTarget(game, shooterOwner, shooter, range) {
  if (!siegeRules(game)) return null;
  const px = shooter.x - 0.5;
  const py = shooter.y - 0.5;
  let best = null;
  let bestRank = Infinity;
  for (const owner of targetOwners(game, shooterOwner)) {
    for (const territory of game.world.territories) {
      if (distanceToRect(px, py, territory.x, territory.y, territory.width, territory.height) > range) continue;
      for (const b of owner.buildings) {
        if (b.territoryId !== territory.id || b.site || b.wrecked) continue;
        const type = game.data.buildingById[b.type];
        if (type.road) continue;
        const d = distanceToRect(px, py, b.x, b.y, b.w, b.h);
        if (d > range) continue;
        const rank = (type.harbor ? 1000 : type.weapon ? 0 : 2000) + d;
        if (rank < bestRank) [best, bestRank] = [{ owner, b }, rank];
      }
    }
  }
  return best;
}

// Treffer: Schaden zählen, bei vollen Lebenspunkten beschädigt. Gibt eine Meldung zurück oder null.
export function hitBuilding(game, owner, b, damage) {
  b.damage = Math.min(hitPointsOf(game, b), (b.damage || 0) + damage);
  b.hitAt = game.time;
  if (b.wrecked || b.damage < hitPointsOf(game, b)) return null;
  b.wrecked = true;
  b.working = false;
  return { kind: owner === game ? 'buildingWrecked' : 'rivalBuildingWrecked', building: b, rival: owner === game ? null : owner };
}

// Reparatur von selbst. Gibt Meldungen zurück (repaired, nur für eigene Gebäude des Spielers).
export function updateSiege(game, dt) {
  const r = siegeRules(game);
  if (!r) return [];
  const news = [];
  for (const owner of [game, ...(game.rivals || [])]) {
    for (const b of owner.buildings) {
      if (!b.damage || game.time - (b.hitAt || 0) < r.repairDelay) continue;
      b.damage = Math.max(0, b.damage - r.repairPerSecond * dt);
      if (b.damage > 0) continue;
      delete b.damage;
      delete b.hitAt;
      if (b.wrecked) {
        delete b.wrecked;
        if (owner === game) news.push({ kind: 'buildingRepaired', building: b });
      }
    }
  }
  return news;
}
