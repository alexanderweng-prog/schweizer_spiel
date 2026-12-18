import { readFileSync } from 'node:fs';
import { DATA_FILES, indexData } from '../src/core/data.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));

// Ereignisse sind in den Tests abgeschaltet (Friedlich); tests/events.test.js schaltet sie gezielt ein.
// Arbeitskräfte und feste Bewohner (Hafen) ebenfalls, ausser mit { workers: true } (tests/workforce.test.js).
export function loadData({ workers = false, logistics = false, economy = false, wellbeing = false } = {}) {
  const files = Object.fromEntries(
    Object.entries(DATA_FILES).map(([key, path]) => [key, Array.isArray(path) ? path.map(load) : load(path)]),
  );
  if (!workers) files.buildings = files.buildings.map(({ workers: _, residents: __, ...type }) => type);
  // Die Schwierigkeit verändert Steuern, Unterhalt und Startgeld nur mit { economy: true } (tests/money.test.js).
  if (!economy) files.difficulties = files.difficulties.map(({ taxFactor: _, upkeepFactor: __, startCoinsFactor: ___, ...d }) => d);
  const data = indexData(files);
  data.mode = { ...data.mode, difficulty: 'peaceful' };
  // Logistik (Baustellen, Karren) ist in den Tests abgeschaltet, ausser mit { logistics: true } (tests/logistics.test.js).
  data.rules = { ...data.rules, logistics: { ...data.rules.logistics, enabled: logistics } };
  // Wohlbefinden (Steuerbonus, Störung durch Betriebe) nur mit { wellbeing: true } (tests/wellbeing.test.js).
  data.rules = { ...data.rules, wellbeing: { ...data.rules.wellbeing, enabled: wellbeing } };
  return data;
}
