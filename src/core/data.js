// Welche Datendateien das Spiel braucht, und Nachschlagetabellen nach id.
// Das Laden selbst geschieht im Browser (fetch) bzw. in den Tests (fs).

export const DATA_FILES = {
  terrain: 'terrain.json',
  resources: 'resources.json',
  goods: 'goods.json',
  buildings: 'buildings.json',
  tiers: 'tiers.json',
  rules: 'rules.json',
  transports: 'transports.json',
  research: 'research.json',
  eras: 'eras.json',
  events: 'events.json',
  difficulties: 'difficulties.json',
  categories: 'categories.json',
  shipNames: 'shipNames.json',
  models: 'models.json', // nur für die 3D-Ansicht
  mode: 'modes/free.json',
  region: 'regions/home.json',
  // Weitere Karten neben der Seekarte (Liste von Dateien)
  extraRegions: ['regions/swiss.json', 'regions/caribbean.json'],
};

const byId = (list) => Object.fromEntries(list.map((item) => [item.id, item]));

export function indexData(raw) {
  return {
    ...raw,
    terrainById: byId(raw.terrain),
    resourceById: byId(raw.resources),
    goodById: byId(raw.goods),
    buildingById: byId(raw.buildings),
    tierById: byId(raw.tiers),
    transportById: byId(raw.transports),
    researchById: byId(raw.research),
    eraById: byId(raw.eras),
    eventById: byId(raw.events),
    difficultyById: byId(raw.difficulties),
  };
}
