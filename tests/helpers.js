import { readFileSync } from 'node:fs';
import { DATA_FILES, indexData } from '../src/core/data.js';
import { placeBuilding } from '../src/core/game.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));

// Ereignisse sind in den Tests abgeschaltet (Friedlich); tests/events.test.js schaltet sie gezielt ein.
// Arbeitskräfte und feste Bewohner (Hafen) ebenfalls, ausser mit { workers: true } (tests/workforce.test.js).
export function loadData({ workers = false, logistics = false, economy = false, wellbeing = false, rivals = false, market = false, ease = false, rivalStart = false } = {}) {
  const files = Object.fromEntries(
    Object.entries(DATA_FILES).map(([key, path]) => [key, Array.isArray(path) ? path.map(load) : load(path)]),
  );
  if (!workers) files.buildings = files.buildings.map(({ workers: _, residents: __, ...type }) => type);
  // Die Schwierigkeit verändert Steuern, Unterhalt und Startgeld nur mit { economy: true } (tests/money.test.js).
  if (!economy) files.difficulties = files.difficulties.map(({ taxFactor: _, upkeepFactor: __, startCoinsFactor: ___, rivals: ____, ...d }) => d);
  // Konkurrenten nur mit { rivals: true } (tests/rivals.test.js).
  if (!rivals) files.rivals = { ...files.rivals, list: [] };
  // Späterer Start (`startAfter`, Karibik nach der Forschung) nur mit { rivalStart: true }; sonst starten alle sofort.
  else if (!rivalStart) files.rivals = { ...files.rivals, list: files.rivals.list.map(({ startAfter: _, ...d }) => d) };
  const data = indexData(files);
  data.mode = { ...data.mode, difficulty: 'peaceful' };
  // Logistik (Baustellen, Karren) ist in den Tests abgeschaltet, ausser mit { logistics: true } (tests/logistics.test.js).
  data.rules = { ...data.rules, logistics: { ...data.rules.logistics, enabled: logistics } };
  // Wohlbefinden (Steuerbonus, Störung durch Betriebe) nur mit { wellbeing: true } (tests/wellbeing.test.js).
  data.rules = { ...data.rules, wellbeing: { ...data.rules.wellbeing, enabled: wellbeing } };
  // Händler mit begrenztem Vorrat und Preisen nach Vorrat nur mit { market: true } (tests/market.test.js).
  data.rules = { ...data.rules, market: { ...data.rules.market, enabled: market } };
  // Leichter Anfang (weniger Schnaps) nur mit { ease: true } (tests/population.test.js).
  data.rules = { ...data.rules, startEase: { ...data.rules.startEase, enabled: ease } };
  return data;
}

// Polizeiwache auf der Testkarte bei (2,4), verbunden über den Hafen. Arbeiter und höhere Stufen brauchen sie in Reichweite.
export function addPolice(game) {
  if (!game.unlocked.includes('police_station')) game.unlocked.push('police_station');
  const type = game.data.buildingById.police_station;
  game.coins += type.cost.coins;
  for (const [good, n] of Object.entries(type.cost)) if (good !== 'coins') game.stock.test[good] = (game.stock.test[good] || 0) + n;
  const result = placeBuilding(game, 'police_station', 2, 4);
  if (!result.ok) throw new Error(result.reason);
  return result.building;
}
