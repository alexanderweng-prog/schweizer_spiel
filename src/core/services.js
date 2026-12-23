// Einrichtungen als Bedürfnis (wie bei Anno 1800): Eine Stufe kann neben Waren auch Einrichtungen brauchen
// (`services` in data/tiers.json, z. B. Arztpraxis, Schule). Erfüllt ist ein solches Bedürfnis, wenn eine
// passende Einrichtung arbeitet und das Haus in ihrer Reichweite liegt (`service.radius` in data/buildings.json).
// Es zählt erst, sobald eine der Einrichtungen freigeschaltet ist; vorher bremst es niemanden.
// Für den Aufstieg reicht eine arbeitende Einrichtung irgendwo auf der Insel (Entscheid Nutzer 23.12.2026);
// die Reichweite zählt für die Bewohnerzahl (h.services). h.servicesIsland hält fest, was auf der Insel arbeitet.
import { distanceToRect } from './footprint.js';
import { isIdle } from './money.js';

// Einrichtungs-Bedürfnisse einer Stufe, die im Spiel schon gelten. Mit `before` gilt eine Vorstufe, solange die
// eigentliche Einrichtung noch nicht freigeschaltet ist (Handwerker: Arztpraxis bis zum Krankenhaus).
export function activeServices(game, tier) {
  const unlocked = (ids) => ids.some((id) => game.unlocked.includes(id));
  return (tier.services || [])
    .map((s) => (unlocked(s.buildings) ? s : s.before && unlocked(s.before.buildings) ? { ...s, ...s.before } : null))
    .filter(Boolean);
}

// Arbeitet die Einrichtung? Fertig, verbunden, nicht stillgelegt; mit Verbrauch nur, solange Waren da sind.
export function serviceWorks(game, b) {
  if (b.site || b.paused || !b.connected) return false;
  const type = game.data.buildingById[b.type];
  if (type.production) return !isIdle(game, b) && b.status === 'working';
  return true;
}

const reaches = (source, radius, house) =>
  distanceToRect(source.x + source.w / 2, source.y + source.h / 2, house.x, house.y, house.w, house.h) <= radius;

// Ist das Einrichtungs-Bedürfnis für dieses Haus erfüllt?
export function serviceMet(game, house, service, sources = game.buildings) {
  return sources.some(
    (b) =>
      service.buildings.includes(b.type) &&
      b.territoryId === house.territoryId &&
      serviceWorks(game, b) &&
      reaches(b, game.data.buildingById[b.type].service.radius, house),
  );
}

// Setzt h.services (in Reichweite) und h.servicesIsland (auf der Insel) = { id: true/false } für alle Wohnhäuser
// (nicht gespeichert, jeden Schritt neu).
export function updateServices(game) {
  const sources = game.buildings.filter((b) => game.data.buildingById[b.type].service);
  const working = sources.filter((b) => serviceWorks(game, b));
  const onIsland = (territoryId, service) => working.some((b) => b.territoryId === territoryId && service.buildings.includes(b.type));
  for (const h of game.buildings) {
    if (!h.tier) continue;
    h.services = {};
    h.servicesIsland = {};
    for (const s of activeServices(game, game.data.tierById[h.tier])) {
      h.services[s.id] = serviceMet(game, h, s, working);
      h.servicesIsland[s.id] = onIsland(h.territoryId, s);
    }
  }
}

// Reichweite einer Einrichtung (für die Anzeige), sonst null.
export const serviceRadius = (game, typeId) => game.data.buildingById[typeId]?.service?.radius ?? null;
