import { readFileSync } from 'node:fs';
import { DATA_FILES, indexData } from '../src/core/data.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));

// Ereignisse sind in den Tests abgeschaltet (Friedlich); tests/events.test.js schaltet sie gezielt ein.
// Arbeitskräfte und feste Bewohner (Hafen) ebenfalls, ausser mit { workers: true } (tests/workforce.test.js).
export function loadData({ workers = false } = {}) {
  const files = Object.fromEntries(
    Object.entries(DATA_FILES).map(([key, path]) => [key, Array.isArray(path) ? path.map(load) : load(path)]),
  );
  if (!workers) files.buildings = files.buildings.map(({ workers: _, residents: __, ...type }) => type);
  const data = indexData(files);
  data.mode = { ...data.mode, difficulty: 'peaceful' };
  return data;
}
