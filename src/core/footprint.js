// Grundfläche von Gebäuden: Breite × Höhe in Kacheln, ab der linken oberen Ecke (x, y).

// Gedrehte Gebäude tauschen Breite und Höhe.
export function sizeOf(type, rotated = false) {
  const [w, h] = type.size || [1, 1];
  return rotated ? { w: h, h: w } : { w, h };
}

export function tilesOf(x, y, w, h) {
  const tiles = [];
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) tiles.push({ x: x + dx, y: y + dy });
  return tiles;
}

// Kacheln direkt neben der Grundfläche (ohne Ecken).
export function edgeTilesOf(x, y, w, h) {
  const tiles = [];
  for (let dx = 0; dx < w; dx++) tiles.push({ x: x + dx, y: y - 1 }, { x: x + dx, y: y + h });
  for (let dy = 0; dy < h; dy++) tiles.push({ x: x - 1, y: y + dy }, { x: x + w, y: y + dy });
  return tiles;
}

// Abstand einer Kachel zur Grundfläche (0 = liegt darin).
export function distanceToRect(px, py, x, y, w, h) {
  const dx = Math.max(x - px, 0, px - (x + w - 1));
  const dy = Math.max(y - py, 0, py - (y + h - 1));
  return Math.hypot(dx, dy);
}
