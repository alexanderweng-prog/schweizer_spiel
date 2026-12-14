import { readFileSync } from 'node:fs';

const load = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));

export function loadData() {
  return {
    terrain: load('terrain.json'),
    resources: load('resources.json'),
    region: load('regions/home.json'),
  };
}
