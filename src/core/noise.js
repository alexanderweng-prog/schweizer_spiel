// Seed-basiertes Value-Noise: weiche Zufallswerte zwischen 0 und 1 für Höhe, Wald usw.
import { createRng } from './rng.js';

const SIZE = 256;

export function createNoise(seed) {
  const rng = createRng(seed);
  const values = Array.from({ length: SIZE }, () => rng.next());
  const perm = rng.shuffle([...Array(SIZE).keys()]);

  const lattice = (ix, iy) => values[perm[(perm[ix & 255] + iy) & 255]];
  const fade = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  function value(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const tx = fade(x - ix);
    const ty = fade(y - iy);
    const top = lerp(lattice(ix, iy), lattice(ix + 1, iy), tx);
    const bottom = lerp(lattice(ix, iy + 1), lattice(ix + 1, iy + 1), tx);
    return lerp(top, bottom, ty);
  }

  // Mehrere Lagen (Oktaven) übereinander: grobe Formen plus feine Details.
  function fractal(x, y, octaves = 4) {
    let sum = 0;
    let amplitude = 1;
    let frequency = 1;
    let total = 0;
    for (let o = 0; o < octaves; o++) {
      sum += amplitude * value(x * frequency, y * frequency);
      total += amplitude;
      amplitude *= 0.5;
      frequency *= 2;
    }
    return sum / total;
  }

  return { value, fractal };
}
