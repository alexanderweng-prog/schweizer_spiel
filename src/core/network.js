// Wegnetz: Welche Gebäude sind über Wege mit einem Lager verbunden?
// Ausserdem die Rohstoff-Effizienz der Produktionsgebäude.
import { distanceToRect, edgeTilesOf, tilesOf } from './footprint.js';

export const tileKey = (x, y) => `${x},${y}`;
const typeOf = (game, b) => game.data.buildingById[b.type];

function reachableFromWarehouses(game) {
  const reached = new Set();
  const queue = [];
  for (const b of game.buildings) {
    if (!typeOf(game, b).warehouse || b.site) continue; // Baustellen verbinden noch nichts
    for (const t of tilesOf(b.x, b.y, b.w, b.h)) {
      reached.add(tileKey(t.x, t.y));
      queue.push(t);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    for (const t of edgeTilesOf(queue[head].x, queue[head].y, 1, 1)) {
      const key = tileKey(t.x, t.y);
      const next = game.occupancy.get(key);
      if (next && !reached.has(key) && typeOf(game, next).road) {
        reached.add(key);
        queue.push(t);
      }
    }
  }
  return reached;
}

// Freie Rohstoffkacheln in Reichweite der Grundfläche. Kacheln unter anderen Gebäuden zählen nicht.
export function countFreeResource(game, rect, near, self = null) {
  let count = 0;
  const r = near.radius;
  for (let y = rect.y - r; y < rect.y + rect.h + r; y++) {
    for (let x = rect.x - r; x < rect.x + rect.w + r; x++) {
      if (distanceToRect(x, y, rect.x, rect.y, rect.w, rect.h) > r) continue;
      if (game.tileAt(x, y)?.resource !== near.id) continue;
      const occupant = game.occupancy.get(tileKey(x, y));
      if (!occupant || occupant === self) count++;
    }
  }
  return count;
}

export function efficiencyAt(game, type, rect, self = null) {
  if (!type.nearResource) return 1;
  return Math.min(1, countFreeResource(game, rect, type.nearResource, self) / type.nearResource.required);
}

// Nach jedem Bauen oder Abreissen aufrufen. `roads`: Gebiet, dessen Wegnetz sich geändert hat (nur dort rechnen die
// Karren ihre Wege neu); false = Wegnetz unverändert; ohne Angabe überall neu.
export function refresh(game, roads) {
  if (roads === undefined) game.netVersion = (game.netVersion || 0) + 1;
  else if (roads) (game.roadVersions ??= {})[roads] = (game.roadVersions[roads] || 0) + 1;
  const reached = reachableFromWarehouses(game);
  for (const b of game.buildings) {
    const type = typeOf(game, b);
    // Bauten im Meer brauchen keinen Weg: verbunden, sobald die Insel einen Hafen hat.
    if (type.offshore) b.connected = game.buildings.some((h) => h.territoryId === b.territoryId && typeOf(game, h).harbor);
    else if (type.road || (type.warehouse && !b.site)) {
      b.connected = reached.has(tileKey(b.x, b.y));
    } else {
      b.connected = edgeTilesOf(b.x, b.y, b.w, b.h).some((t) => reached.has(tileKey(t.x, t.y)));
    }
    b.efficiency = efficiencyAt(game, type, b, b);
  }
}
