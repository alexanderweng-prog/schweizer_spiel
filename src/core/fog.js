// Nebel: Die Weltkarte ist in Felder zu `rules.fogCell` Kacheln geteilt. Ein Feld ist erkundet, sobald
// ein Transportmittel es in Sichtweite hatte. Ein Gebiet ist erst sichtbar, wenn es entdeckt ist,
// dann aber ganz.
// Das Raster deckt alle Karten ab (Weltkoordinaten); Nebel gibt es aber nur auf Seekarten.
import { distanceToRect } from './footprint.js';
import { mapAt, seaMaps, worldExtent } from './world.js';

const cellSize = (game) => game.data.rules.fogCell;

export function initFog(game) {
  const size = cellSize(game);
  const { width, height } = worldExtent(game.world);
  const cols = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  game.fog = { cols, rows, explored: new Uint8Array(cols * rows) };
  clearOutsideSeas(game);
}

// Felder, die keine Seekarte berühren (Landkarten, Lücken), gelten als erkundet: dort liegt kein Nebel.
function clearOutsideSeas(game) {
  const size = cellSize(game);
  const { cols, rows, explored } = game.fog;
  const seas = seaMaps(game.world);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const touches = seas.some((m) => c * size < m.x + m.width && (c + 1) * size > m.x && r * size < m.y + m.height && (r + 1) * size > m.y);
      if (!touches) explored[r * cols + c] = 1;
    }
  }
}

// Erkundet alle Felder, die näher als `radius` an (x, y) liegen.
export function revealAround(game, x, y, radius) {
  const size = cellSize(game);
  const { cols, rows, explored } = game.fog;
  const [c0, c1] = [Math.max(0, Math.floor((x - radius) / size)), Math.min(cols - 1, Math.floor((x + radius) / size))];
  const [r0, r1] = [Math.max(0, Math.floor((y - radius) / size)), Math.min(rows - 1, Math.floor((y + radius) / size))];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (distanceToRect(x, y, c * size, r * size, size, size) <= radius) explored[r * cols + c] = 1;
    }
  }
}

// Erkundet alle Felder über einem Gebiet (beim Entdecken: die Insel wird ganz sichtbar).
export function revealTerritory(game, territory) {
  const size = cellSize(game);
  const { cols, explored } = game.fog;
  for (let r = Math.floor(territory.y / size); r <= Math.floor((territory.y + territory.height - 1) / size); r++) {
    for (let c = Math.floor(territory.x / size); c <= Math.floor((territory.x + territory.width - 1) / size); c++) {
      explored[r * cols + c] = 1;
    }
  }
}

export function updateFog(game) {
  for (const t of game.transports) if (!t.away && !t.voyage) revealAround(game, t.x, t.y, game.data.transportById[t.type].sight);
}

export function isExplored(game, x, y) {
  const size = cellSize(game);
  const c = Math.floor(x / size);
  const r = Math.floor(y / size);
  if (c < 0 || r < 0 || c >= game.fog.cols || r >= game.fog.rows) return false;
  return game.fog.explored[r * game.fog.cols + c] === 1;
}

// Ist die Kachel zu sehen? Gebiete nur, wenn entdeckt; offenes Meer, wenn erkundet.
export function isVisible(game, x, y) {
  const tile = game.tileAt(x, y);
  if (tile?.territory) return game.discovered.includes(tile.territory.id);
  // Nebel gibt es nur auf Seekarten; ausserhalb (Gebirge einer Landkarte) ist alles sichtbar.
  if ((mapAt(game.world, x, y)?.background || 'sea') !== 'sea') return !!tile;
  return isExplored(game, x, y);
}

// Für den Spielstand: erkundete Felder als Zeichenkette aus 0 und 1, zeilenweise mit `cols` Spalten.
export const fogToString = (game) => game.fog.explored.join('');
// Ältere Spielstände haben weniger Spalten (Raster nur über der Seekarte): Zeilen einzeln übernehmen.
export function fogFromString(game, text, cols = game.fog.cols) {
  const { explored } = game.fog;
  explored.fill(0);
  const rows = Math.min(game.fog.rows, Math.floor(text.length / cols));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < Math.min(cols, game.fog.cols); c++) explored[r * game.fog.cols + c] = text[r * cols + c] === '1' ? 1 : 0;
  }
  clearOutsideSeas(game);
}
