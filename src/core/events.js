// Störfaktoren: zufällige Ereignisse aus data/events.json, Häufigkeit nach Schwierigkeit
// (data/difficulties.json). Der Zufall hängt am Seed und wird mitgespeichert.
// Aktives Ereignis: { type, territoryId | buildingId, endsAt, defended }
import { deriveSeed, randomStep } from './rng.js';
import { distanceToRect } from './footprint.js';
import { removeBuilding } from './game.js';

function random(game) {
  const step = randomStep(game.rngState);
  game.rngState = step.state;
  return step.value;
}

export function initEvents(game, difficulty) {
  game.rngState = deriveSeed(game.seed, 'events');
  game.events = [];
  setDifficulty(game, difficulty);
}

// Setzt die Schwierigkeit und plant das nächste Ereignis neu (null = keine Ereignisse).
export function setDifficulty(game, difficulty) {
  game.difficulty = difficulty;
  const interval = game.data.difficultyById[difficulty].eventInterval;
  game.nextEventAt = interval ? game.time + interval * (0.75 + random(game) * 0.5) : null;
}

function matches(type, filter) {
  if (filter.production && !type.production) return false;
  if (filter.nearResource && !filter.nearResource.includes(type.nearResource?.id)) return false;
  if (filter.excludeFlags?.some((flag) => type[flag])) return false;
  return true;
}

const typeOf = (game, b) => game.data.buildingById[b.type];
const eventDef = (game, ev) => game.data.eventById[ev.type];
const buildingById = (game, id) => game.buildings.find((b) => b.id === id);

// Betrifft das Ereignis dieses Gebäude?
function affects(game, ev, building) {
  if (!matches(typeOf(game, building), eventDef(game, ev).filter)) return false;
  return ev.buildingId ? ev.buildingId === building.id : ev.territoryId === building.territoryId;
}

export const eventsFor = (game, building) => game.events.filter((ev) => affects(game, ev, building));

// Faktor für die Produktion: 1 = ungestört, 0 = steht still.
export function productionFactor(game, building) {
  return eventsFor(game, building).reduce((f, ev) => f * (eventDef(game, ev).productionFactor ?? 1), 1);
}

// Faktor für die Fahrt eines Transportmittels im Gebiet eines Ereignisses.
export function speedFactor(game, transport) {
  let factor = 1;
  for (const ev of game.events) {
    const def = eventDef(game, ev);
    if (!def.shipSpeedFactor || !ev.territoryId) continue;
    const t = game.world.territories.find((x) => x.id === ev.territoryId);
    if (distanceToRect(transport.x, transport.y, t.x, t.y, t.width, t.height) === 0) factor *= def.shipSpeedFactor;
  }
  return factor;
}

// Mögliche Ziele eines Ereignistyps (Gebäude bzw. Gebiete mit passenden Gebäuden).
function candidates(game, def) {
  const fitting = game.buildings.filter(
    (b) => !b.site && matches(typeOf(game, b), def.filter) && !game.events.some((ev) => ev.type === def.id && affects(game, ev, b)),
  );
  if (def.target === 'building') return fitting.map((b) => ({ buildingId: b.id }));
  return [...new Set(fitting.map((b) => b.territoryId))].map((territoryId) => ({ territoryId }));
}

// Steht ein verbundenes Abwehrgebäude in Reichweite des Ziels?
function defended(game, def, target) {
  if (!def.defense || !target.buildingId) return false;
  const b = buildingById(game, target.buildingId);
  return game.buildings.some(
    (d) =>
      d.type === def.defense.building &&
      d.connected &&
      !d.site &&
      distanceToRect(d.x + d.w / 2, d.y + d.h / 2, b.x, b.y, b.w, b.h) <= def.defense.radius,
  );
}

function weightedPick(game, options) {
  let r = random(game) * options.reduce((sum, o) => sum + o.def.weight, 0);
  for (const o of options) {
    r -= o.def.weight;
    if (r < 0) return o;
  }
  return options[options.length - 1];
}

// Löst ein Ereignis aus (in Tests auch gezielt mit typeId und target).
export function triggerEvent(game, typeId = null, target = null) {
  const options = game.data.events
    .filter((def) => !typeId || def.id === typeId)
    .map((def) => ({ def, targets: target ? [target] : candidates(game, def) }))
    .filter((o) => o.targets.length);
  if (!options.length) return null;
  const { def, targets } = weightedPick(game, options);
  const chosen = targets[Math.floor(random(game) * targets.length)];
  const ev = { type: def.id, ...chosen, endsAt: game.time + def.duration, defended: false };
  if (defended(game, def, chosen)) {
    ev.defended = true;
    ev.endsAt = game.time + def.defense.duration;
    if (def.defense.duration === 0) return { kind: 'prevented', event: ev };
  }
  game.events.push(ev);
  return { kind: 'started', event: ev };
}

// Ein Simulationsschritt. Gibt Meldungen zurück: { kind: started|prevented|ended|destroyed, event, building }.
export function updateEvents(game) {
  const reports = [];
  for (const ev of [...game.events]) {
    const building = ev.buildingId && buildingById(game, ev.buildingId);
    if (ev.buildingId && !building) {
      game.events = game.events.filter((e) => e !== ev); // Gebäude wurde abgerissen
      continue;
    }
    if (game.time < ev.endsAt) continue;
    game.events = game.events.filter((e) => e !== ev);
    if (eventDef(game, ev).destroys && !ev.defended) {
      removeBuilding(game, building);
      reports.push({ kind: 'destroyed', event: ev, building });
    } else {
      reports.push({ kind: 'ended', event: ev, building });
    }
  }
  if (game.nextEventAt !== null && game.time >= game.nextEventAt) {
    const report = triggerEvent(game);
    if (report) reports.push({ ...report, building: report.event.buildingId && buildingById(game, report.event.buildingId) });
    setDifficulty(game, game.difficulty);
  }
  return reports;
}
