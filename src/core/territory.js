// Gelände eines Gebiets (hier: einer Insel) aus einem Seed erzeugen.
import { createNoise } from './noise.js';
import { deriveSeed } from './rng.js';
import { distanceFrom, floodFill, forEachNeighbor } from './grid.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Höhe 0..1: Noise, das zum Rand hin abfällt, damit eine Insel im Meer entsteht.
function elevationMap(seed, width, height, params) {
  const noise = createNoise(deriveSeed(seed, 'elevation'));
  const elevation = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = (x / (width - 1)) * 2 - 1;
      const ny = (y / (height - 1)) * 2 - 1;
      const falloff = 1 - (nx * nx + ny * ny);
      // Kontrast des Noise erhöhen, damit die Küste unregelmässig wird.
      const e = clamp01((noise.fractal(x * params.noiseScale, y * params.noiseScale, params.octaves) - 0.5) * params.contrast + 0.5);
      const margin = Math.min(x, y, width - 1 - x, height - 1 - y);
      const edge = margin < params.seaMargin ? 0 : 1; // Randstreifen bleibt immer Meer
      elevation[y * width + x] = edge * clamp01(params.shapeWeight * falloff + (1 - params.shapeWeight) * e);
    }
  }
  return elevation;
}

function classify(e, params) {
  if (e < params.seaLevel) return 'sea';
  if (e >= params.mountainLevel) return 'mountain';
  if (e >= params.hillLevel) return 'hill';
  return 'plains';
}

// Nur die grösste Landmasse bleibt Land, kleine Inselchen werden Meer.
function keepLargestLandmass(terrain, width, height) {
  const isLand = (i) => terrain[i] !== 'sea';
  const visited = new Uint8Array(terrain.length);
  let largest = null;
  for (let i = 0; i < terrain.length; i++) {
    if (visited[i] || !isLand(i)) continue;
    const part = floodFill(width, height, [i], isLand);
    let size = 0;
    for (let j = 0; j < part.length; j++) {
      if (part[j]) {
        visited[j] = 1;
        size++;
      }
    }
    if (!largest || size > largest.size) largest = { part, size };
  }
  for (let i = 0; i < terrain.length; i++) {
    if (isLand(i) && !largest.part[i]) terrain[i] = 'sea';
  }
}

// Wasser ohne Verbindung zum Kartenrand ist ein See.
function markLakes(terrain, width, height) {
  const border = [];
  for (let x = 0; x < width; x++) border.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) border.push(y * width, y * width + width - 1);
  const ocean = floodFill(width, height, border, (i) => terrain[i] === 'sea');
  for (let i = 0; i < terrain.length; i++) {
    if (terrain[i] === 'sea' && !ocean[i]) terrain[i] = 'lake';
  }
}

// Landkacheln direkt am Meer werden Küste.
function markCoast(terrain, width, height) {
  const coast = [];
  for (let i = 0; i < terrain.length; i++) {
    if (terrain[i] === 'sea' || terrain[i] === 'lake') continue;
    forEachNeighbor(width, height, i, (n) => {
      if (terrain[n] === 'sea') coast.push(i);
    });
  }
  for (const i of coast) terrain[i] = 'coast';
}

export function generateTerrain(seed, width, height, params) {
  const elevation = elevationMap(seed, width, height, params);
  const terrain = Array.from(elevation, (e) => classify(e, params));
  keepLargestLandmass(terrain, width, height);
  markLakes(terrain, width, height);
  markCoast(terrain, width, height);

  // Abstand zur Küstenlinie: für Land bis zum Meer, für Meer bis zum Land.
  const toSea = distanceFrom(width, height, (i) => terrain[i] === 'sea');
  const toLand = distanceFrom(width, height, (i) => terrain[i] !== 'sea' && terrain[i] !== 'lake');
  const coastDistance = terrain.map((t, i) => (t === 'sea' ? toLand[i] : toSea[i]));

  // Tal statt Insel: das Meer rundherum wird Gebirge, die Küste wird Hang.
  // Erst nach dem Küstenabstand, damit Regeln wie «Wald im Inneren» weiter gelten.
  if (params.landlocked) {
    for (let i = 0; i < terrain.length; i++) {
      if (terrain[i] === 'sea') terrain[i] = 'mountain';
      else if (terrain[i] === 'coast') terrain[i] = 'hill';
    }
  }

  return { width, height, elevation, terrain, coastDistance };
}
