// Ein Simulationsschritt: Unterhalt, Produktion, Versorgung der Bewohner.
import { recordTrend } from './trend.js';
import { openGate, storageCapacity } from './game.js';
import { updateHouses } from './population.js';
import { checkResearch } from './progress.js';
import { updateTransports } from './transport.js';
import { updateRoutes } from './route.js';
import { updateShipyards } from './shipyard.js';
import { productionFactor, updateEvents } from './events.js';
import { workforceFactor, workforceOf } from './workforce.js';

const hasAll = (stock, goods) => Object.entries(goods).every(([id, n]) => stock[id] >= n);

function runProduction(game, building, production, dt, workforce) {
  if (!building.connected) {
    building.status = 'notConnected';
    return;
  }
  const stock = game.stock[building.territoryId];
  if (!building.working) {
    const inputs = production.inputs || {};
    const capacity = storageCapacity(game, building.territoryId);
    const hasSpace = Object.entries(production.outputs).every(([id, n]) => stock[id] + n <= capacity);
    if (!hasSpace) {
      building.status = 'storageFull';
      return;
    }
    if (!hasAll(stock, inputs)) {
      building.status = 'noInputs';
      return;
    }
    for (const [id, n] of Object.entries(inputs)) stock[id] -= n;
    building.working = true;
  }
  const staffed = workforceFactor(workforce, game.data.buildingById[building.type]);
  const factor = productionFactor(game, building) * staffed;
  building.status = factor > 0 ? 'working' : staffed > 0 ? 'disrupted' : 'noWorkers';
  building.progress += (dt * building.efficiency * factor) / production.time;
  // Kleine Toleranz gegen Rundungsfehler (sonst dauert ein Arbeitsgang einen Schritt zu lange).
  if (building.progress >= 1 - 1e-9) {
    const capacity = storageCapacity(game, building.territoryId);
    for (const [id, n] of Object.entries(production.outputs)) stock[id] = Math.min(capacity, stock[id] + n);
    game.researchPoints += production.research || 0;
    game.coins += production.coins || 0;
    building.working = false;
    building.progress = Math.max(0, building.progress - 1); // Überschuss zählt für den nächsten Gang
  }
}

// Leistung eines Betriebs pro Minute: `full` bei vollem Betrieb (Rohstoffe in Reichweite eingerechnet),
// `factor` ist der Anteil, mit dem er gerade arbeitet (Arbeitskräfte, Ereignisse; 0 wenn er steht).
export function productionRate(game, building, workforce = workforceOf(game, building.territoryId)) {
  const type = game.data.buildingById[building.type];
  const p = type.production;
  if (!p) return null;
  const perMinute = (60 / p.time) * building.efficiency;
  const scale = (goods) => Object.fromEntries(Object.entries(goods || {}).map(([id, n]) => [id, n * perMinute]));
  const stopped = !building.connected || building.paused || ['noInputs', 'storageFull'].includes(building.status);
  return {
    inputs: scale(p.inputs),
    outputs: scale(p.outputs),
    research: (p.research || 0) * perMinute,
    coins: (p.coins || 0) * perMinute,
    factor: stopped ? 0 : productionFactor(game, building) * workforceFactor(workforce, type),
  };
}

// Gibt zurück, was in diesem Schritt neu passiert ist (für Meldungen in der Oberfläche).
export function simulate(game, dt) {
  game.time += dt;
  const workforce = {};
  for (const b of game.buildings) {
    const type = game.data.buildingById[b.type];
    const upkeepShare = b.paused ? game.data.rules.pausedUpkeepShare : 1;
    if (type.upkeep) game.coins -= (type.upkeep * upkeepShare * dt) / 60;
    if (type.production && !b.paused) {
      workforce[b.territoryId] ??= workforceOf(game, b.territoryId);
      runProduction(game, b, type.production, dt, workforce[b.territoryId]);
    }
  }
  updateHouses(game, dt);
  const built = updateShipyards(game, dt);
  updateRoutes(game);
  const discovered = updateTransports(game, dt);
  for (const territory of [...discovered]) {
    const valley = territory.gate && openGate(game, territory);
    if (valley) discovered.push(valley);
  }
  const events = updateEvents(game);
  recordTrend(game);
  return { available: checkResearch(game), discovered, built, events };
}
