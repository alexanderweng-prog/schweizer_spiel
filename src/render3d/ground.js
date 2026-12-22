// Geländehöhen für die 3D-Ansicht, ohne Three.js. Nur Darstellung: Die Spielregeln kennen keine Höhe.
// Jede Kachel ist ein Fächer aus vier Dreiecken: vier Ecken und die Mitte.
import { distanceFrom } from '../core/grid.js';
import { mapById } from '../core/world.js';
import { hash } from '../render/sprites.js';

const LAND_MARGIN = 26; // Kacheln Gebirge rund um ein Tal
const SEA_FADE = 5; // so viele Kacheln vom Ufer bis zum tiefen Meer
export const SEA_FLOOR = -1.7;
const isWater = (id) => id === 'sea' || id === 'lake';

// Weiches Rauschen 0..1 mit Hügeln von etwa `size` Kacheln, damit Gebirge Gipfel und Täler bekommt
function softNoise(x, y, size) {
  const [gx, gy] = [Math.floor(x / size), Math.floor(y / size)];
  const smooth = (t) => t * t * (3 - 2 * t);
  const [u, v] = [smooth(x / size - gx), smooth(y / size - gy)];
  const at = (dx, dy) => hash(gx + dx, gy + dy, 12);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

function buildChunk(world, t, heights) {
  const background = mapById(world, t.map)?.background || 'sea';
  const m = background === 'sea' ? 0 : LAND_MARGIN;
  const [x0, y0, w, h] = [t.x - m, t.y - m, t.width + 2 * m, t.height + 2 * m];
  const tile = (list, x, y, outside) => {
    const lx = x - m;
    const ly = y - m;
    return lx >= 0 && ly >= 0 && lx < t.width && ly < t.height ? list[ly * t.width + lx] : outside;
  };
  const terrain = Array.from({ length: w * h }, (_, i) => tile(t.terrain, i % w, Math.floor(i / w), background));
  const resource = terrain.map((_, i) => tile(t.resource, i % w, Math.floor(i / w), null));
  const toLand = distanceFrom(w, h, (i) => !isWater(terrain[i]));
  const toLow = distanceFrom(w, h, (i) => terrain[i] !== 'mountain');

  // Tiefe des Meeres 0..1: am Ufer flach, am Rand des Gebiets immer tief (sonst sähe man dessen Rechteck).
  const center = new Float32Array(w * h);
  for (let i = 0; i < center.length; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    const r = hash(x0 + x, y0 + y, 11);
    const def = heights[terrain[i]];
    if (terrain[i] === 'sea') {
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const depth = Math.min(1, Math.max((toLand[i] < 0 ? SEA_FADE : toLand[i] - 0.4) / SEA_FADE, 1 - edge / 3));
      center[i] = -0.25 + (SEA_FLOOR + 0.25) * depth;
    } else {
      const inside = terrain[i] === 'mountain' ? Math.min(toLow[i] < 0 ? 6 : toLow[i], 6) * def.rise * (0.3 + 1.1 * softNoise(x0 + x, y0 + y, 7)) : 0;
      center[i] = def.height + inside + r * (def.rough || 0);
    }
  }

  // Ecken: Mittel der vier Kacheln; am Ufer knapp über oder unter Wasser, das rundet die Küste ab.
  const corner = new Float32Array((w + 1) * (h + 1));
  for (let y = 0; y <= h; y++) {
    for (let x = 0; x <= w; x++) {
      let sum = 0;
      let land = 0;
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const i = Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx));
        sum += center[i];
        if (!isWater(terrain[i])) land++;
      }
      corner[y * (w + 1) + x] = land === 0 || land === 4 ? sum / 4 : [0, -0.12, 0.03, 0.08][land];
    }
  }
  return { id: t.id, territory: t, x: x0, y: y0, w, h, terrain, resource, center, corner };
}

export function createGround(world, heights) {
  const chunks = new Map();
  const chunkOf = (t) => {
    if (!chunks.has(t.id)) chunks.set(t.id, buildChunk(world, t, heights));
    return chunks.get(t.id);
  };
  const find = (x, y) => {
    for (const c of chunks.values()) if (x >= c.x && y >= c.y && x < c.x + c.w && y < c.y + c.h) return c;
    return null;
  };

  // Höhe an einem beliebigen Punkt (nur über bereits gebauten Gebieten, sonst Wasserhöhe 0)
  function heightAt(wx, wy) {
    const c = find(wx, wy);
    if (!c) return 0;
    const x = Math.floor(wx - c.x);
    const y = Math.floor(wy - c.y);
    const u = wx - c.x - x;
    const v = wy - c.y - y;
    const k = y * (c.w + 1) + x;
    const [tl, tr, bl, br] = [c.corner[k], c.corner[k + 1], c.corner[k + c.w + 1], c.corner[k + c.w + 2]];
    const mid = c.center[y * c.w + x];
    // a, b: Ecken der Kante; s: Lage entlang der Kante, d: Abstand davon
    const plane = (a, b, s, d) => a + (b - a) * s + (2 * mid - a - b) * d;
    if (v <= u && v <= 1 - u) return plane(tl, tr, u, v);
    if (v >= u && v >= 1 - u) return plane(bl, br, u, 1 - v);
    return u < 0.5 ? plane(tl, bl, v, u) : plane(tr, br, v, 1 - u);
  }

  // Standhöhe eines Gebäudes: höchste Kachelmitte der Grundfläche (Lücken darunter füllt ein Sockel)
  function baseOf({ x, y, w = 1, h = 1 }) {
    let top = 0.12;
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) top = Math.max(top, heightAt(x + dx + 0.5, y + dy + 0.5));
    return top;
  }

  return { chunkOf, heightAt, baseOf };
}
