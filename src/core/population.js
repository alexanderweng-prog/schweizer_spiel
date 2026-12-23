// Wohnhäuser: Bedürfnisse decken, Bewohner wachsen lassen, Steuern, Aufstieg.
import { taxOf } from './money.js';
import { missingFor, pay } from './game.js';
import { exodus, updateWellbeing } from './wellbeing.js';
import { activeServices, updateServices } from './services.js';

const SATISFIED = 0.9; // ab diesem Anteil gilt ein Bedürfnis als erfüllt
const SMOOTHING_SECONDS = 30; // so träge reagiert die Zufriedenheit

const tierOf = (game, house) => game.data.tierById[house.tier];

// Leichter Anfang (`startEase` in data/rules.json): Für die genannten Stufen und Waren gilt am Anfang nur der Anteil
// `share` des Verbrauchs; er steigt mit der Einwohnerzahl (alle Inseln) gleichmässig bis `until` auf den vollen Wert.
export function easeFactor(game) {
  const ease = game.data.rules.startEase;
  if (!ease?.enabled) return 1;
  let residents = 0;
  for (const b of game.buildings) if (b.tier) residents += b.residents;
  return ease.share + (1 - ease.share) * Math.min(1, residents / ease.until);
}

// Verbrauch je Bewohner und Minute für ein Bedürfnis, mit dem leichten Anfang (`factor` aus easeFactor).
export function needRate(game, tierId, need, factor = easeFactor(game)) {
  const ease = game.data.rules.startEase;
  const eased = factor < 1 && ease.tiers.includes(tierId) && ease.goods.includes(need.good);
  return need.perResidentPerMinute * (eased ? factor : 1);
}

// Verteilt die vorhandenen Waren anteilig auf alle verbundenen Häuser einer Insel.
function supplyNeeds(game, houses, territoryId, dt) {
  const stock = game.stock[territoryId];
  const demand = {};
  const factor = easeFactor(game);
  for (const h of houses) {
    if (!h.connected) continue;
    for (const need of tierOf(game, h).needs) {
      demand[need.good] = (demand[need.good] || 0) + (h.residents * needRate(game, h.tier, need, factor) * dt) / 60;
    }
  }
  const ratio = {};
  for (const [good, amount] of Object.entries(demand)) {
    ratio[good] = amount > 0 ? Math.min(1, stock[good] / amount) : 1;
    stock[good] -= amount * ratio[good];
  }
  const blend = Math.min(1, dt / SMOOTHING_SECONDS);
  for (const h of houses) {
    for (const need of tierOf(game, h).needs) {
      const target = h.connected ? ratio[need.good] : 0;
      const current = h.satisfaction[need.good] ?? 0;
      h.satisfaction[need.good] = current + (target - current) * blend;
    }
  }
}

// Jedes erfüllte Bedürfnis erlaubt einen Teil der Bewohner über der Grundbelegung.
// Einrichtungen (Arztpraxis, Schule …) zählen wie Waren, sobald sie freigeschaltet sind.
export function targetResidents(game, house) {
  const tier = tierOf(game, house);
  const services = activeServices(game, tier);
  const count = tier.needs.length + services.length;
  const share = count ? (tier.maxResidents - tier.baseResidents) / count : 0;
  const fulfilled =
    tier.needs.filter((n) => (house.satisfaction[n.good] ?? 0) >= SATISFIED).length + services.filter((sv) => house.services?.[sv.id]).length;
  return tier.baseResidents + Math.floor(fulfilled * share);
}

function growOrShrink(game, house, dt) {
  const tier = tierOf(game, house);
  house.growTimer += dt;
  if (house.growTimer < tier.growInterval) return;
  house.growTimer = 0;
  // Sehr schlechtes Wohlbefinden: Bewohner ziehen aus, einer je Takt, bis auf einen.
  if (exodus(game, house)) {
    house.residents = Math.max(1, house.residents - 1);
    return;
  }
  house.residents += Math.sign(targetResidents(game, house) - house.residents);
}

export function updateHouses(game, dt) {
  updateWellbeing(game);
  updateServices(game);
  // Häuser je Gebiet einmal sammeln (statt je Gebiet alle Gebäude zu durchsuchen).
  const byTerritory = new Map();
  for (const b of game.buildings) {
    if (!b.tier || b.site) continue;
    if (!byTerritory.has(b.territoryId)) byTerritory.set(b.territoryId, []);
    byTerritory.get(b.territoryId).push(b);
  }
  for (const [territoryId, houses] of byTerritory) {
    supplyNeeds(game, houses, territoryId, dt);
    for (const h of houses) {
      growOrShrink(game, h, dt);
      game.coins += (taxOf(game, h) * dt) / 60;
    }
  }
  taxFixedResidents(game, dt);
}

// Feste Bewohner (z. B. im Hafen) zahlen Steuern, brauchen aber keine Waren.
function taxFixedResidents(game, dt) {
  for (const b of game.buildings) {
    if (game.data.buildingById[b.type].residents) game.coins += (taxOf(game, b) * dt) / 60;
  }
}

export function upgradeStatus(game, house) {
  const tier = tierOf(game, house);
  if (!tier.upgrade) return { ok: false, reason: 'Höchste Stufe erreicht' };
  const research = tier.upgrade.research && game.data.researchById[tier.upgrade.research];
  if (research && !game.researched.includes(research.id)) return { ok: false, reason: `Braucht Forschung «${research.name}»` };
  // Für den Aufstieg reicht eine arbeitende Einrichtung auf der Insel; die Reichweite zählt für die Bewohnerzahl.
  const missingService = activeServices(game, tier).find((sv) => !(house.servicesIsland ?? house.services)?.[sv.id]);
  if (missingService) return { ok: false, reason: `Braucht ${missingService.name} auf der Insel` };
  const allMet = tier.needs.every((n) => (house.satisfaction[n.good] ?? 0) >= SATISFIED);
  // «Voll» heisst: so viele Bewohner, wie die Versorgung erlaubt. Ohne Einrichtung in Reichweite ist das weniger
  // als die Höchstzahl, sonst würde die Reichweite über die Bewohnerzahl doch wieder zur Pflicht.
  if (!allMet || house.residents < targetResidents(game, house)) {
    return { ok: false, reason: 'Bedürfnisse noch nicht erfüllt oder Haus nicht voll' };
  }
  const missing = missingFor(game, game.stock[house.territoryId], tier.upgrade.cost);
  if (Object.keys(missing).length) return { ok: false, reason: 'Baumaterial fehlt', missing };
  return { ok: true };
}

export function upgradeHouse(game, house) {
  const status = upgradeStatus(game, house);
  if (!status.ok) return status;
  const tier = tierOf(game, house);
  pay(game, game.stock[house.territoryId], tier.upgrade.cost);
  house.tier = tier.upgrade.to;
  house.residents = Math.max(house.residents, game.data.tierById[house.tier].baseResidents);
  return { ok: true };
}

// Rückbau: eine Stufe zurück (die Stufe, deren Aufstieg zu dieser führt). Das Baumaterial des Aufstiegs gibt es nicht zurück.
export function previousTier(game, house) {
  return game.data.tiers.find((t) => t.upgrade?.to === house.tier) || null;
}

export function downgradeHouse(game, house) {
  const previous = house.tier && previousTier(game, house);
  if (!previous) return { ok: false, reason: 'Niedrigste Stufe, Rückbau nicht möglich' };
  if (house.site) return { ok: false, reason: 'Noch im Bau' };
  house.tier = previous.id;
  house.residents = Math.min(house.residents, previous.maxResidents);
  house.growTimer = 0;
  // Bedürfnisse der höheren Stufe fallen weg.
  const needs = new Set(previous.needs.map((n) => n.good));
  for (const good of Object.keys(house.satisfaction || {})) if (!needs.has(good)) delete house.satisfaction[good];
  return { ok: true };
}
