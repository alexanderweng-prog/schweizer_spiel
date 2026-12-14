// Wegfindung auf dem Kachelraster (A*), z. B. für Schiffe auf dem Meer.
// passable(x, y) entscheidet, welche Kacheln befahrbar sind.

const DIRECTIONS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

// Kleiner Binär-Heap nach Priorität.
class Heap {
  constructor() {
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  push(item, priority) {
    const a = this.items;
    a.push({ item, priority });
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (a[parent].priority <= a[i].priority) break;
      [a[parent], a[i]] = [a[i], a[parent]];
      i = parent;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].priority < a[m].priority) m = l;
        if (r < a.length && a[r].priority < a[m].priority) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top.item;
  }
}

// Kürzester Weg von start nach goal (Kacheln { x, y }), ohne die Startkachel. null = kein Weg.
// Diagonale Schritte nur, wenn beide Nachbarkacheln befahrbar sind (keine Abkürzung über Landecken).
export function findPath(width, height, passable, start, goal) {
  if (!passable(goal.x, goal.y)) return null;
  const key = (x, y) => y * width + x;
  const octile = (x, y) => {
    const dx = Math.abs(x - goal.x);
    const dy = Math.abs(y - goal.y);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const cost = new Map([[key(start.x, start.y), 0]]);
  const cameFrom = new Map();
  const open = new Heap();
  open.push(start, octile(start.x, start.y));

  while (open.size) {
    const current = open.pop();
    if (current.x === goal.x && current.y === goal.y) {
      const path = [];
      for (let k = key(goal.x, goal.y); cameFrom.has(k); k = cameFrom.get(k)) path.push({ x: k % width, y: Math.floor(k / width) });
      return path.reverse();
    }
    const base = cost.get(key(current.x, current.y));
    for (const [dx, dy, step] of DIRECTIONS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height || !passable(nx, ny)) continue;
      if (dx && dy && !(passable(current.x + dx, current.y) && passable(current.x, current.y + dy))) continue;
      const k = key(nx, ny);
      const next = base + step;
      if (next >= (cost.get(k) ?? Infinity)) continue;
      cost.set(k, next);
      cameFrom.set(k, key(current.x, current.y));
      open.push({ x: nx, y: ny }, next + octile(nx, ny));
    }
  }
  return null;
}

// Nächste befahrbare Kachel um (x, y), höchstens maxDistance Schritte entfernt.
export function nearestPassable(passable, x, y, maxDistance = 8) {
  for (let d = 0; d <= maxDistance; d++) {
    let best = null;
    for (let dy = -d; dy <= d; dy++) {
      for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || !passable(x + dx, y + dy)) continue;
        const dist = Math.hypot(dx, dy);
        if (!best || dist < best.dist) best = { x: x + dx, y: y + dy, dist };
      }
    }
    if (best) return { x: best.x, y: best.y };
  }
  return null;
}
