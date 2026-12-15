// Ein Simulationsschritt: Unterhalt, Produktion, Versorgung der Bewohner.
import { recordTrend } from './trend.js';
import { storageCapacity } from './game.js';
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
  const events = updateEvents(game);
  recordTrend(game);
  return { available: checkResearch(game), discovered, built, events };
}
