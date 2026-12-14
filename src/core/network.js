// Wegnetz: Welche Gebäude sind über Wege mit einem Lager verbunden?
// Ausserdem die Rohstoff-Effizienz der Produktionsgebäude.

export const tileKey = (x, y) => `${x},${y}`;
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function reachableFromWarehouses(game) {
  const reached = new Set();
  const queue = [];
  for (const b of game.buildings) {
    if (game.data.buildingById[b.type].warehouse) {
      reached.add(tileKey(b.x, b.y));
      queue.push(b);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    for (const [dx, dy] of NEIGHBORS) {
      const key = tileKey(x + dx, y + dy);
      const next = game.occupancy.get(key);
      if (next && !reached.has(key) && game.data.buildingById[next.type].road) {
        reached.add(key);
        queue.push(next);
      }
    }
  }
  return reached;
}

// Freie Rohstoffkacheln im Kreis um (x, y). Kacheln unter anderen Gebäuden zählen nicht.
export function countFreeResource(game, x, y, near, self = null) {
  let count = 0;
  const r = near.radius;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const tile = game.tileAt(x + dx, y + dy);
      if (tile?.resource !== near.id) continue;
      const occupant = game.occupancy.get(tileKey(x + dx, y + dy));
      if (!occupant || occupant === self) count++;
    }
  }
  return count;
}

export function efficiencyAt(game, type, x, y, self = null) {
  if (!type.nearResource) return 1;
  return Math.min(1, countFreeResource(game, x, y, type.nearResource, self) / type.nearResource.required);
}

// Nach jedem Bauen oder Abreissen aufrufen.
export function refresh(game) {
  const reached = reachableFromWarehouses(game);
  for (const b of game.buildings) {
    const type = game.data.buildingById[b.type];
    if (type.road || type.warehouse) {
      b.connected = reached.has(tileKey(b.x, b.y));
    } else {
      b.connected = NEIGHBORS.some(([dx, dy]) => reached.has(tileKey(b.x + dx, b.y + dy)));
    }
    b.efficiency = efficiencyAt(game, type, b.x, b.y, b);
  }
}
