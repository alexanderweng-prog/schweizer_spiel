// Störfaktoren: zufällige Ereignisse aus data/events.json, Häufigkeit nach Schwierigkeit
// (data/difficulties.json). Der Zufall hängt am Seed und wird mitgespeichert.
// Aktives Ereignis: { type, territoryId | buildingId, endsAt, defended, spreadAt }
// Ein Ereignis mit `steal` (Diebstahl) nimmt beim Ausbruch einen Anteil der grössten Ware aus dem Inselvorrat
// (`share`, höchstens `max`); `requiresUnlocked` = erst möglich, wenn dieses Gebäude (die Abwehr) freigeschaltet ist.
// Ein Ereignis mit `spread` (Brand) springt alle `interval` s auf ein Nachbargebäude über
// (Lücke höchstens `distance` Kacheln), solange es nicht gelöscht wird.
import { deriveSeed, randomStep } from './rng.js';
import { distanceToRect } from './footprint.js';
import { onMap, removeBuilding } from './game.js';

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
  // Felder: Ackerboden in der Nähe oder ausdrücklich genannt (`buildings`, z. B. Kartoffelfeld ohne Bodenbedingung).
  if (filter.nearResource && !filter.nearResource.includes(type.nearResource?.id) && !filter.buildings?.includes(type.id)) return false;
  if (filter.excludeFlags?.some((flag) => type[flag])) return false;
  if (filter.flags && !filter.flags.every((flag) => type[flag])) return false;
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
  // `requiresUnlocked` (eine Kennung oder eine Liste): Das Ereignis trifft nur Karten, auf denen eine dieser
  // Abwehren schon freigeschaltet ist und gebaut werden kann (Polizeiwache der Heimat bzw. der Karibik).
  const required = [].concat(def.requiresUnlocked || []).filter((id) => game.unlocked.includes(id));
  if (def.requiresUnlocked && !required.length) return [];
  const mapOf = (b) => game.world.territories.find((t) => t.id === b.territoryId)?.map;
  const allowed = (b) => !def.requiresUnlocked || required.some((id) => onMap(game, game.data.buildingById[id], mapOf(b)));
  const fitting = game.buildings.filter(
    (b) =>
      !b.site &&
      matches(typeOf(game, b), def.filter) &&
      allowed(b) &&
      !game.events.some((ev) => ev.type === def.id && affects(game, ev, b)),
  );
  if (def.target === 'building') return fitting.map((b) => ({ buildingId: b.id }));
  return [...new Set(fitting.map((b) => b.territoryId))].map((territoryId) => ({ territoryId }));
}

// Abwehrgebäude eines Ereignisses: `defense.building` ist eine Kennung oder eine Liste.
const defenders = (def) => [].concat(def.defense?.building || []);

// Steht ein verbundenes Abwehrgebäude in Reichweite des Ziels?
function defended(game, def, target) {
  if (!def.defense || !target.buildingId) return false;
  const b = buildingById(game, target.buildingId);
  return game.buildings.some(
    (d) =>
      defenders(def).includes(d.type) &&
      d.connected &&
      !d.site &&
      distanceToRect(d.x + d.w / 2, d.y + d.h / 2, b.x, b.y, b.w, b.h) <= def.defense.radius,
  );
}

// Reichweite, in der ein Gebäudetyp ein Ereignis abwehrt (Feuerwache, Jäger), sonst null.
// Gemessen von der Mitte des Abwehrgebäudes bis zum Rand des Ziels.
export function defenseRadius(data, typeId) {
  return data.events.find((def) => defenders(def).includes(typeId))?.defense.radius ?? null;
}

// Freie Kacheln zwischen zwei Grundflächen (0 = sie berühren sich).
const gap = (a, b) =>
  Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));

// Nachbargebäude, auf die ein Ereignis überspringen kann.
function spreadTargets(game, def, building) {
  return game.buildings.filter(
    (b) =>
      b !== building &&
      !b.site &&
      b.territoryId === building.territoryId &&
      gap(building, b) <= def.spread.distance &&
      matches(typeOf(game, b), def.filter) &&
      !game.events.some((ev) => ev.type === def.id && ev.buildingId === b.id),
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

// Diebstahl: Anteil der grössten Ware im Vorrat des Gebiets. Hält fest, was fehlt (ev.stolen = { good, amount }).
function steal(game, def, ev) {
  const territoryId = ev.territoryId || buildingById(game, ev.buildingId)?.territoryId;
  const stock = game.stock[territoryId];
  if (!stock) return;
  const [good, have] = Object.entries(stock).sort((a, b) => b[1] - a[1])[0] || [];
  const amount = Math.min(def.steal.max, Math.floor((have || 0) * def.steal.share));
  if (amount < 1) return;
  stock[good] -= amount;
  ev.stolen = { good, amount };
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
  if (def.spread) ev.spreadAt = game.time + def.spread.interval;
  if (defended(game, def, chosen)) {
    ev.defended = true;
    ev.endsAt = game.time + def.defense.duration;
    if (def.defense.duration === 0) return { kind: 'prevented', event: ev };
  }
  if (def.steal) steal(game, def, ev);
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
    const def = eventDef(game, ev);
    // Eine Abwehr, die erst nach dem Ausbruch fertig wird (oder Anschluss bekommt), greift sofort ein.
    if (!ev.defended && def.defense && defended(game, def, ev)) {
      ev.defended = true;
      ev.endsAt = Math.min(ev.endsAt, game.time + def.defense.duration);
      reports.push({ kind: 'responding', event: ev, building });
    }
    if (def.spread && !ev.defended && game.time >= (ev.spreadAt ?? Infinity)) {
      ev.spreadAt += def.spread.interval;
      const targets = spreadTargets(game, def, building);
      if (targets.length) {
        const target = targets[Math.floor(random(game) * targets.length)];
        const report = triggerEvent(game, def.id, { buildingId: target.id });
        if (report) reports.push({ ...report, kind: report.kind === 'started' ? 'spread' : report.kind, building: target, from: building });
      }
    }
    if (game.time < ev.endsAt) continue;
    game.events = game.events.filter((e) => e !== ev);
    if (def.destroys && !ev.defended) {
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
