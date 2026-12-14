import { readFileSync } from 'node:fs';
import { DATA_FILES, indexData } from '../src/core/data.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));

export function loadData() {
  return indexData(Object.fromEntries(Object.entries(DATA_FILES).map(([key, path]) => [key, load(path)])));
}
