// Wohlbefinden je Wohnhaus (wie bei Anno 1800): Einrichtungen in Reichweite heben es, Betriebe in Reichweite senken es.
// Ein guter Wert gibt einen Steuerbonus, ein schlechter einen Abzug; bei sehr schlechtem Wert ziehen Bewohner aus.
// Werte in `wellbeing` (data/rules.json); Gebäude mit `wellbeing: { radius, value }` oder `nuisance: "<Art>"`.
// Reichweite: von der Mitte der Quelle bis zum Rand des Hauses (wie bei Feuerwache und Jäger).
import { distanceToRect } from './footprint.js';
import { isIdle } from './money.js';
import { levelOf } from './game.js';

// Wirkung einer Einrichtung { radius, value }; eine Ausbaustufe (`levels`, z. B. Marktplatz) überschreibt sie.
export const effectOf = (game, b) => levelOf(game, b)?.wellbeing ?? game.data.buildingById[b.type].wellbeing;

const rulesOf = (game) => game.data.rules.wellbeing;
export const wellbeingOn = (game) => !!rulesOf(game)?.enabled;

// Störung eines Gebäudetyps im aktuellen Zeitalter: { radius, value } (value negativ) oder null.
export function nuisanceOf(game, typeId, era = game.era) {
  const kind = game.data.buildingById[typeId]?.nuisance;
  const def = kind && rulesOf(game)?.nuisance[kind];
  if (!def) return null;
  return { radius: def.radius, value: def.byEra[era] ?? 0 };
}

// Reichweite, in der ein Gebäudetyp auf Wohnhäuser wirkt (für die Anzeige), sonst null; mit Gebäude gilt dessen Ausbaustufe.
export function wellbeingRadius(game, typeId, b = null) {
  const type = game.data.buildingById[typeId];
  if (type?.wellbeing) return (b ? effectOf(game, b) : type.wellbeing).radius;
  return nuisanceOf(game, typeId)?.radius ?? null;
}

// Wirkt das Gebäude gerade? Fertig, verbunden, nicht stillgelegt; Betriebe (z. B. Gaststätte) nur, wenn sie arbeiten.
function active(game, b) {
  if (b.site || b.paused || !b.connected) return false;
  const type = game.data.buildingById[b.type];
  if (type.wellbeing && type.production) return !isIdle(game, b) && b.status === 'working';
  return true;
}

const inReach = (source, house, radius) =>
  distanceToRect(source.x + source.w / 2, source.y + source.h / 2, house.x, house.y, house.w, house.h) <= radius;

// Wohlbefinden eines Hauses mit Aufschlüsselung: { value, parts: [{ type, value, count }] }.
// Einrichtungen zählen je Typ einmal, Störungen zählen je Betrieb.
export function wellbeingOf(game, house, sources = game.buildings) {
  const parts = {};
  for (const b of sources) {
    if (b.territoryId !== house.territoryId || !active(game, b)) continue;
    const type = game.data.buildingById[b.type];
    if (type.wellbeing) {
      // Je Typ zählt die stärkste Einrichtung in Reichweite (z. B. ein ausgebauter Marktplatz).
      const effect = effectOf(game, b);
      if (inReach(b, house, effect.radius) && !(parts[b.type]?.value >= effect.value)) parts[b.type] = { type: b.type, value: effect.value, count: 1 };
      continue;
    }
    const nuisance = nuisanceOf(game, b.type);
    if (nuisance?.value && inReach(b, house, nuisance.radius)) {
      const part = (parts[b.type] ??= { type: b.type, value: 0, count: 0 });
      part.value += nuisance.value;
      part.count += 1;
    }
  }
  const list = Object.values(parts);
  return { value: list.reduce((sum, p) => sum + p.value, 0), parts: list };
}

// Faktor auf die Steuern eines Hauses (1 = normal).
export function taxFactorOf(game, house) {
  if (!wellbeingOn(game) || !house.tier) return 1;
  const r = rulesOf(game);
  const share = (house.wellbeing || 0) * r.taxPerPoint;
  return 1 + Math.max(-r.maxTaxMalus, Math.min(r.maxTaxBonus, share));
}

// Ziehen Bewohner aus?
export const exodus = (game, house) => wellbeingOn(game) && (house.wellbeing || 0) <= rulesOf(game).exodusAt;

// Berechnet das Wohlbefinden aller Wohnhäuser neu (h.wellbeing, nicht gespeichert).
export function updateWellbeing(game) {
  if (!wellbeingOn(game)) return;
  const sources = game.buildings.filter((b) => {
    const type = game.data.buildingById[b.type];
    return type.wellbeing || type.nuisance;
  });
  for (const h of game.buildings) if (h.tier) h.wellbeing = wellbeingOf(game, h, sources).value;
}
