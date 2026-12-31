// Geldhaushalt: Steuern je Stufe und Unterhalt je Gebäudetyp, jeweils pro Minute.
// Dazu Münzen aus Betrieben (Münzprägerei). Dieselben Regeln nutzt die Simulation (economy.js, population.js) und die Anzeige.

// Betriebe, die gerade nichts herstellen, zahlen nur den Anteil `idleUpkeepShare` (data/rules.json).
import { productionRate } from './economy.js';
import { houseFactor } from './events.js';
import { taxFactorOf } from './wellbeing.js';
import { localTier } from './workforce.js';

const IDLE = ['notConnected', 'noInputs', 'storageFull', 'outputFull', 'noWorkers', 'disrupted'];

export const isIdle = (game, b) => !!game.data.buildingById[b.type].production && IDLE.includes(b.status);

// Anteil des Unterhalts, den ein Gebäude gerade zahlt (Baustellen: nichts).
export function upkeepShare(game, b) {
  const rules = game.data.rules;
  if (b.site) return 0;
  if (b.paused) return rules.pausedUpkeepShare;
  if (isIdle(game, b)) return rules.idleUpkeepShare ?? 1;
  return 1;
}

// Faktoren der Schwierigkeit (data/difficulties.json); fehlt einer, gilt 1. Konkurrenten haben eigene (`rivals`).
const difficulty = (game) => {
  const d = game.data.difficultyById[game.difficulty] || {};
  return game.isRival ? d.rivals || {} : d;
};

// Unterhalt eines Gebäudes pro Minute, wie er gerade anfällt.
export const upkeepOf = (game, b) =>
  (game.data.buildingById[b.type].upkeep || 0) * upkeepShare(game, b) * (difficulty(game).upkeepFactor ?? 1);

// Steuern eines Gebäudes pro Minute (Wohnhaus oder feste Bewohner wie im Hafen). Wohnhäuser: mit Wohlbefinden.
export function taxOf(game, b) {
  const tier = b.tier || game.data.buildingById[b.type].residents?.tier;
  if (!tier || !b.connected || b.site) return 0;
  return (b.residents || 0) * game.data.tierById[tier].tax * (difficulty(game).taxFactor ?? 1) * taxFactorOf(game, b)
    * (b.tier ? houseFactor(game, b, 'taxFactor') : 1);
}

// Unterhalt der Soldaten pro Minute (`war.troops.upkeep` je Soldat in den Vorräten der eigenen Inseln und an Bord).
export function soldiersOf(game) {
  const own = new Set(game.buildings.filter((b) => game.data.buildingById[b.type].harbor).map((b) => b.territoryId));
  let n = 0;
  for (const id of own) n += Math.floor(game.stock[id]?.soldiers || 0);
  for (const t of game.transports || []) n += Math.floor(t.cargo?.soldiers || 0);
  return n;
}
export const troopUpkeep = (game) => {
  const r = game.data.rivals?.war?.troops;
  return r && game.data.goodById.soldiers ? soldiersOf(game) * r.upkeep : 0;
};

// { income: { stufe: n }, expenses: { gebäudetyp: n }, net } pro Minute. Soldaten zählen unter der Kaserne.
export function moneyFlow(game) {
  const income = {};
  const expenses = {};
  const minted = {};
  for (const b of game.buildings) {
    const type = game.data.buildingById[b.type];
    const tax = taxOf(game, b);
    if (tax) {
      const tier = b.tier || localTier(game, type.residents.tier, b.territoryId);
      income[tier] = (income[tier] || 0) + tax;
    }
    const cost = upkeepOf(game, b);
    if (cost) expenses[b.type] = (expenses[b.type] || 0) + cost;
    if (type.production?.coins && !b.site) {
      const rate = productionRate(game, b);
      if (rate.factor) minted[b.type] = (minted[b.type] || 0) + rate.coins * rate.factor;
    }
  }
  const troops = troopUpkeep(game);
  if (troops && game.data.buildingById.barracks) expenses.barracks = (expenses.barracks || 0) + troops;
  const sum = (o) => Object.values(o).reduce((a, n) => a + n, 0);
  return { income, minted, expenses, net: sum(income) + sum(minted) - sum(expenses) };
}
