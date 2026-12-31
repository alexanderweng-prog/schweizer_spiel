// Wegfindung auf dem Kachelraster (A*), z. B. für Schiffe auf dem Meer.
// passable(x, y) entscheidet, welche Kacheln befahrbar sind.

const DIRECTIONS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

// Kleiner Binär-Heap nach Priorität (Kachelschlüssel als Zahl, parallele Felder statt Objekte: weniger Speicherarbeit).
class Heap {
  constructor() {
    this.keys = [];
    this.prios = [];
  }
  get size() {
    return this.keys.length;
  }
  push(item, priority) {
    const k = this.keys;
    const p = this.prios;
    k.push(item);
    p.push(priority);
    let i = k.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (p[parent] <= p[i]) break;
      [k[parent], k[i]] = [k[i], k[parent]];
      [p[parent], p[i]] = [p[i], p[parent]];
      i = parent;
    }
  }
  pop() {
    const k = this.keys;
    const p = this.prios;
    const top = k[0];
    const lastK = k.pop();
    const lastP = p.pop();
    if (k.length) {
      k[0] = lastK;
      p[0] = lastP;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && p[l] < p[m]) m = l;
        if (r < k.length && p[r] < p[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [p[m], p[i]] = [p[i], p[m]];
        i = m;
      }
    }
    return top;
  }
}

// Wiederverwendete Felder für Kosten und Herkunft je Kachel; `stamp` markiert, was zur laufenden Suche gehört
// (sonst müsste man für jede Suche über eine Million Kacheln neu anlegen).
let buffers = null;
function buffersFor(size) {
  if (!buffers || buffers.cost.length < size) {
    buffers = { cost: new Float64Array(size), from: new Int32Array(size), stamp: new Uint32Array(size), run: 0 };
  }
  buffers.run += 1;
  if (buffers.run >= 0xffffffff) {
    buffers.stamp.fill(0);
    buffers.run = 1;
  }
  return buffers;
}

// Kürzester Weg von start nach goal (Kacheln { x, y }), ohne die Startkachel. null = kein Weg.
// Diagonale Schritte nur, wenn beide Nachbarkacheln befahrbar sind (keine Abkürzung über Landecken).
export function findPath(width, height, passable, start, goal) {
  if (!passable(goal.x, goal.y)) return null;
  const { cost, from, stamp, run } = buffersFor(width * height);
  const octile = (x, y) => {
    const dx = Math.abs(x - goal.x);
    const dy = Math.abs(y - goal.y);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const startKey = start.y * width + start.x;
  const goalKey = goal.y * width + goal.x;
  stamp[startKey] = run;
  cost[startKey] = 0;
  from[startKey] = -1;
  const open = new Heap();
  open.push(startKey, octile(start.x, start.y));

  while (open.size) {
    const current = open.pop();
    if (current === goalKey) {
      const path = [];
      for (let k = goalKey; k !== startKey; k = from[k]) path.push({ x: k % width, y: Math.floor(k / width) });
      return path.reverse();
    }
    const cx = current % width;
    const cy = (current - cx) / width;
    const base = cost[current];
    for (const [dx, dy, step] of DIRECTIONS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height || !passable(nx, ny)) continue;
      if (dx && dy && !(passable(cx + dx, cy) && passable(cx, cy + dy))) continue;
      const k = ny * width + nx;
      const next = base + step;
      if (stamp[k] === run && next >= cost[k]) continue;
      stamp[k] = run;
      cost[k] = next;
      from[k] = current;
      open.push(k, next + octile(nx, ny));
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
