// Übersicht: Probleme eines Gebäudes und Gebäude je Insel mit Effizienz.
// Reine Logik, die Darstellung steht in src/ui/hud.js und src/ui/overviewPanel.js.
import { hitPointsOf } from './siege.js';
import { activeServices } from './services.js';
import { storageCapacity } from './game.js';
import { productionRate } from './economy.js';
import { ferryGroup, localTier, workforceOf } from './workforce.js';
import { inputTarget, logisticsOn } from './logistics.js';
import { eventsFor } from './events.js';

// Unter diesem Anteil gelten Rohstoffe in Reichweite als Problem.
const LOW_RESOURCES = 0.75;
// Bedürfnisse darunter gelten als nicht erfüllt (wie im Hausfenster).
const NEED_MET = 0.9;

const goodName = (data, id) => data.goodById[id].name;
const list = (data, ids) => ids.map((id) => goodName(data, id)).join(', ');

// Eingangswaren, die für den nächsten Arbeitsgang fehlen.
function missingInputs(game, b, inputs) {
  const store = logisticsOn(game) ? b.input || {} : game.stock[b.territoryId];
  return Object.entries(inputs).filter(([id, n]) => (store[id] || 0) < n).map(([id]) => id);
}

// Probleme eines Gebäudes: [{ level: 'bad' | 'warn', key, text }]. key fasst gleiche Probleme in der Übersicht zusammen.
// bad = steht still oder fehlt etwas Wichtiges, warn = läuft eingeschränkt.
export function problemsOf(game, b, workforce = workforceOf(game, b.territoryId)) {
  const data = game.data;
  const type = data.buildingById[b.type];
  const result = [];
  const add = (level, key, text) => result.push({ level, key, text });
  const needsRoad = !type.road && !type.warehouse;

  if (b.site) {
    if (!b.connected) add('bad', 'notConnected', 'Keine Wegverbindung: Karren kommen nicht hin');
    const missing = Object.entries(b.site.goods).filter(([id, n]) => (b.site.delivered[id] || 0) < n);
    if (missing.length) {
      const stock = game.stock[b.territoryId];
      const empty = missing.filter(([id, n]) => (stock[id] || 0) < n - (b.site.delivered[id] || 0)).map(([id]) => id);
      if (empty.length) add('bad', 'siteNoMaterial', `Material fehlt im Lager: ${list(data, empty)}`);
      else add('warn', 'siteWaiting', `Material unterwegs: ${list(data, missing.map(([id]) => id))}`);
    }
    return result;
  }

  // Krieg (src/core/siege.js): beschädigt steht es still, repariert sich aber von selbst.
  if (b.wrecked) add('bad', 'wrecked', 'Im Krieg beschädigt: steht still, bis es von selbst repariert ist');
  else if (b.damage) add('warn', 'damaged', `Im Krieg beschossen (${Math.round(hitPointsOf(game, b) - b.damage)} von ${hitPointsOf(game, b)} Lebenspunkten): repariert sich, sobald der Beschuss aufhört`);
  if (needsRoad && !b.connected) add('bad', 'notConnected', 'Keine Wegverbindung zu Hafen oder Lager');
  if (type.ferry && b.connected && !b.site && ferryGroup(game, b.territoryId).length < 2) {
    add('warn', 'ferryAlone', 'Noch keine andere Insel hat einen Fähranleger');
  }
  for (const ev of eventsFor(game, b)) add('bad', 'event', `Ereignis: ${data.eventById[ev.type].name}`);

  if (type.production && b.connected) {
    if (b.paused) add('warn', 'paused', 'Stillgelegt');
    else {
      const p = type.production;
      if (b.status === 'noInputs') {
        const ids = missingInputs(game, b, p.inputs || {});
        const stock = game.stock[b.territoryId];
        // Fehlt die Ware auch im Inselvorrat, muss der Spieler etwas tun; sonst bringen die Karren sie.
        const none = ids.filter((id) => (stock[id] || 0) < inputTarget(game, p.inputs[id]) || !logisticsOn(game));
        if (none.length) add('bad', 'noInputs', `Eingangsware fehlt: ${list(data, none)}`);
        else add('warn', 'inputsComing', `Wartet auf Lieferung: ${list(data, ids)}`);
      }
      // Volles Lager der Insel bei dieser Ware heisst: Es gibt zu viele solche Betriebe.
      const full = Object.keys(p.outputs || {}).filter((id) => (game.stock[b.territoryId][id] || 0) >= storageCapacity(game, b.territoryId));
      const tooMany = `Zu viel ${list(data, full)}: Lager der Insel voll. Stilllegen spart Unterhalt`;
      if (b.status === 'outputFull') add('warn', full.length ? 'oversupply' : 'outputFull', full.length ? tooMany : 'Ausgangslager voll, Karren holen nicht schnell genug ab');
      if (b.status === 'storageFull') add('warn', full.length ? 'oversupply' : 'storageFull', full.length ? tooMany : 'Lager der Insel voll');
      if (type.workers) {
        const w = workforce[type.workers.tier] || { available: 0, needed: 0 };
        const tier = data.tierById[localTier(game, type.workers.tier, b.territoryId)].name;
        if (!w.available) add('bad', 'noWorkers', `Keine Arbeitskräfte (${tier})`);
        else if (w.available < w.needed) {
          add('warn', 'fewWorkers', `Zu wenig Arbeitskräfte: ${w.available} von ${w.needed} ${tier} auf der Insel`);
        }
      }
      if (type.nearResource && b.efficiency < LOW_RESOURCES) {
        add(b.efficiency <= 0 ? 'bad' : 'warn', 'resources', `Rohstoffe in Reichweite: ${Math.round(b.efficiency * 100)} %`);
      }
    }
  }

  if (b.tier && b.connected) {
    const tier = data.tierById[b.tier];
    const unmet = tier.needs.filter((n) => (b.satisfaction[n.good] ?? 0) < NEED_MET).map((n) => n.good);
    if (unmet.length) add('warn', 'needs', `Bedürfnisse nicht erfüllt: ${list(data, unmet)}`);
    const missing = activeServices(game, tier).filter((sv) => !b.services?.[sv.id]).map((sv) => sv.name);
    if (missing.length) add('warn', 'services', `Fehlt in Reichweite: ${missing.join(', ')}`);
  }
  return result;
}

// Effizienz eines Betriebs 0..1: Rohstoffe in Reichweite × Anteil, mit dem er arbeitet (0 wenn er steht).
export function efficiencyOf(game, b, workforce) {
  const rate = productionRate(game, b, workforce);
  return rate ? b.efficiency * rate.factor : null;
}

// Gebäude eines Gebiets, gruppiert nach Typ (ohne Wege).
// Zeilen: { type, count, sites, paused, efficiency (Durchschnitt der Betriebe in Betrieb oder null),
//           problems: [{ key, level, text, count }],
//           problemBuildings (alle Gebäude mit Problem, schwere zuerst) }.
// Häuser zusätzlich je Stufe: { tier, count, residents, maxResidents }.
export function territorySummary(game, territoryId) {
  const data = game.data;
  const workforce = workforceOf(game, territoryId);
  const rows = new Map();
  const houses = new Map();
  for (const b of game.buildings) {
    if (b.territoryId !== territoryId) continue;
    const type = data.buildingById[b.type];
    if (type.road) continue;
    const row = rows.get(b.type) || { type: b.type, count: 0, sites: 0, paused: 0, effSum: 0, effCount: 0, problems: new Map(), bad: [], warn: [] };
    rows.set(b.type, row);
    row.count++;
    if (b.site) row.sites++;
    else if (b.paused) row.paused++;
    else if (type.production) {
      row.effSum += efficiencyOf(game, b, workforce);
      row.effCount++;
    }
    const found = problemsOf(game, b, workforce);
    if (found.length) row[found.some((p) => p.level === 'bad') ? 'bad' : 'warn'].push(b);
    for (const p of found) {
      const entry = row.problems.get(p.key) || { key: p.key, level: p.level, text: p.text, count: 0 };
      entry.count++;
      if (p.level === 'bad') entry.level = 'bad';
      row.problems.set(p.key, entry);
    }
    if (b.tier && !b.site) {
      const tier = data.tierById[b.tier];
      const h = houses.get(b.tier) || { tier: b.tier, count: 0, residents: 0, maxResidents: 0 };
      houses.set(b.tier, h);
      h.count++;
      h.residents += b.residents;
      h.maxResidents += tier.maxResidents;
    }
  }
  const order = (id) => data.buildings.findIndex((t) => t.id === id);
  const buildings = [...rows.values()]
    .sort((a, b) => order(a.type) - order(b.type))
    .map(({ effSum, effCount, problems, bad, warn, ...row }) => ({
      ...row,
      problemBuildings: [...bad, ...warn],
      efficiency: effCount ? effSum / effCount : null,
      problems: [...problems.values()],
    }));
  const tierOrder = (id) => data.tiers.findIndex((t) => t.id === id);
  return { buildings, houses: [...houses.values()].sort((a, b) => tierOrder(a.tier) - tierOrder(b.tier)), workforce };
}

// Gebiete mit eigenem Lager (besiedelt), in der Reihenfolge der Weltdaten.
export function settledTerritories(game) {
  return game.world.territories.filter((t) =>
    game.buildings.some((b) => b.territoryId === t.id && !b.site && game.data.buildingById[b.type].warehouse),
  );
}

// Karren eines Gebiets: wie viele es gibt und wie viele gerade unterwegs sind.
export function cartSummary(game, territoryId) {
  const carts = (game.carts || []).filter((c) => c.territoryId === territoryId);
  const busy = carts.filter((c) => c.cargo || c.path.length || c.legs.length).length;
  return { total: carts.length, busy };
}
