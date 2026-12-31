// Ein Simulationsschritt: Unterhalt, Produktion, Versorgung der Bewohner.
import { updateSquadrons } from './squadron.js';
import { recordTrend } from './trend.js';
import { openGate, storageCapacity } from './game.js';
import { easeFactor, needRate, updateHouses } from './population.js';
import { checkResearch, checkTierUnlocks } from './progress.js';
import { updateTransports } from './transport.js';
import { updateRoutes } from './route.js';
import { updateShipyards } from './shipyard.js';
import { updateMarkets } from './market.js';
import { updatePirates } from './pirates.js';
import { updateCombat } from './combat.js';
import { updateFleet } from './fleet.js';
import { productionFactor, updateEvents } from './events.js';
import { workforceFactor, workforceOf } from './workforce.js';
import { logisticsOn, outputCapacity, updateCarts, updateSites } from './logistics.js';
import { refresh } from './network.js';
import { updateVoyages } from './voyage.js';
import { troopUpkeep, upkeepOf } from './money.js';
import { recordStats } from './stats.js';
import { updateRivals } from './rivals.js';

const hasAll = (stock, goods) => Object.entries(goods).every(([id, n]) => (stock[id] || 0) >= n);

function runProduction(game, building, production, dt, workforce) {
  building.watchedFrom ??= game.time;
  if (!building.connected) {
    building.status = 'notConnected';
    return;
  }
  // Mit Logistik arbeitet der Betrieb aus seinem Eingangslager in sein Ausgangslager; Karren fahren die Waren.
  const logistics = logisticsOn(game);
  const stock = logistics ? (building.input ??= {}) : game.stock[building.territoryId];
  const out = logistics ? (building.output ??= {}) : stock;
  const capacityFor = (n) => (logistics ? outputCapacity(game, n) : storageCapacity(game, building.territoryId));
  if (!building.working) {
    const inputs = production.inputs || {};
    const hasSpace = Object.entries(production.outputs).every(([id, n]) => (out[id] || 0) + n <= capacityFor(n));
    if (!hasSpace) {
      building.status = logistics ? 'outputFull' : 'storageFull';
      return;
    }
    // `coinCost`: Münzen je Arbeitsgang (Kaserne), bezahlt bei Beginn.
    if (!hasAll(stock, inputs) || game.coins < (production.coinCost || 0)) {
      building.status = 'noInputs';
      return;
    }
    for (const [id, n] of Object.entries(inputs)) stock[id] -= n;
    game.coins -= production.coinCost || 0;
    building.working = true;
  }
  const staffed = workforceFactor(workforce, game.data.buildingById[building.type]);
  const factor = productionFactor(game, building) * staffed;
  building.status = factor > 0 ? 'working' : staffed > 0 ? 'disrupted' : 'noWorkers';
  building.progress += (dt * building.efficiency * factor) / production.time;
  // Kleine Toleranz gegen Rundungsfehler (sonst dauert ein Arbeitsgang einen Schritt zu lange).
  if (building.progress >= 1 - 1e-9) {
    for (const [id, n] of Object.entries(production.outputs)) out[id] = Math.min(capacityFor(n), (out[id] || 0) + n);
    game.researchPoints += production.research || 0;
    game.coins += production.coins || 0;
    building.working = false;
    building.progress = Math.max(0, building.progress - 1); // Überschuss zählt für den nächsten Gang
    (building.done ??= []).push(game.time);
  }
}

// Fertige Arbeitsgänge der letzten Minute (nicht gespeichert). `span`: wie lange schon gemessen wird, höchstens 60 s.
export function recentCycles(game, building) {
  building.done = (building.done || []).filter((t) => t > game.time - 60);
  return { count: building.done.length, span: Math.min(60, game.time - (building.watchedFrom ?? game.time)) };
}

// Leistung eines Betriebs pro Minute: `full` bei vollem Betrieb (Rohstoffe in Reichweite eingerechnet),
// `factor` ist der Anteil, mit dem er gerade arbeitet (Arbeitskräfte, Ereignisse; 0 wenn er steht).
export function productionRate(game, building, workforce = workforceOf(game, building.territoryId)) {
  const type = game.data.buildingById[building.type];
  const p = type.production;
  if (!p) return null;
  const perMinute = (60 / p.time) * building.efficiency;
  const scale = (goods) => Object.fromEntries(Object.entries(goods || {}).map(([id, n]) => [id, n * perMinute]));
  const stopped = !building.connected || building.paused || building.site || ['noInputs', 'storageFull', 'outputFull'].includes(building.status);
  return {
    inputs: scale(p.inputs),
    outputs: scale(p.outputs),
    research: (p.research || 0) * perMinute,
    coins: (p.coins || 0) * perMinute,
    factor: stopped ? 0 : productionFactor(game, building) * workforceFactor(workforce, type),
  };
}

// Gibt zurück, was in diesem Schritt neu passiert ist (für Meldungen in der Oberfläche).
// Unterhalt, Produktion, Baustellen, Karren und Wohnhäuser eines Besitzers (Spieler oder Konkurrent, src/core/rivals.js).
export function runSettlements(game, dt) {
  const workforce = {};
  game.coins -= (troopUpkeep(game) * dt) / 60; // Unterhalt der Soldaten (src/core/conquest.js)
  for (const b of game.buildings) {
    const type = game.data.buildingById[b.type];
    if (b.site) continue; // Baustellen kosten nichts und arbeiten nicht
    if (type.upkeep) game.coins -= (upkeepOf(game, b) * dt) / 60;
    if (type.production && !b.paused) {
      workforce[b.territoryId] ??= workforceOf(game, b.territoryId);
      runProduction(game, b, type.production, dt, workforce[b.territoryId]);
    }
  }
  if (logisticsOn(game)) {
    const finished = updateSites(game, dt);
    if (finished.length) refresh(game);
    updateCarts(game, dt);
  }
  updateHouses(game, dt);
}

export function simulate(game, dt) {
  game.time += dt;
  runSettlements(game, dt);
  const built = updateShipyards(game, dt);
  updateRoutes(game);
  updateSquadrons(game);
  const fleet = updateFleet(game);
  const arrived = [];
  const discovered = [...updateTransports(game, dt), ...updateVoyages(game, dt, arrived)];
  for (const territory of [...discovered]) {
    const valley = territory.gate && openGate(game, territory);
    if (valley) discovered.push(valley);
  }
  const naval = [...fleet, ...updatePirates(game, dt), ...updateCombat(game, dt)];
  const events = updateEvents(game);
  const rivals = updateRivals(game, dt);
  updateMarkets(game, dt);
  recordTrend(game);
  recordStats(game);
  return { available: checkResearch(game), unlocked: checkTierUnlocks(game), discovered, built, events, arrived, naval, rivals };
}

// Herstellung und Verbrauch je Ware auf einem Gebiet, jetzt, pro Minute:
// { made, usedByBuildings, usedByResidents, producers } (je Ware eine Zahl, producers = Anzahl Betriebe).
export function goodsBalance(game, territoryId) {
  const workforce = workforceOf(game, territoryId);
  const made = {};
  const usedByBuildings = {};
  const usedByResidents = {};
  const producers = {};
  const ease = easeFactor(game);
  const add = (into, goods, factor) => {
    for (const [id, n] of Object.entries(goods)) into[id] = (into[id] || 0) + n * factor;
  };
  for (const b of game.buildings) {
    if (b.territoryId !== territoryId || b.site) continue;
    const type = game.data.buildingById[b.type];
    if (type.production && !b.paused) {
      const rate = productionRate(game, b, workforce);
      add(made, rate.outputs, rate.factor);
      add(usedByBuildings, rate.inputs, rate.factor);
      for (const id of Object.keys(rate.outputs)) producers[id] = (producers[id] || 0) + 1;
    }
    if (b.tier && b.connected) {
      for (const need of game.data.tierById[b.tier].needs) {
        usedByResidents[need.good] = (usedByResidents[need.good] || 0) + b.residents * needRate(game, b.tier, need, ease);
      }
    }
  }
  return { made, usedByBuildings, usedByResidents, producers };
}
