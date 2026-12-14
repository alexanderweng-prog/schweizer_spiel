import { readFileSync } from 'node:fs';
import { DATA_FILES, indexData } from '../src/core/data.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));

// Ereignisse sind in den Tests abgeschaltet (Friedlich); tests/events.test.js schaltet sie gezielt ein.
export function loadData() {
  const data = indexData(Object.fromEntries(Object.entries(DATA_FILES).map(([key, path]) => [key, load(path)])));
  data.mode = { ...data.mode, difficulty: 'peaceful' };
  return data;
}
