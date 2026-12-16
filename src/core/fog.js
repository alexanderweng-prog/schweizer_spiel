// Nebel: Die Weltkarte ist in Felder zu `rules.fogCell` Kacheln geteilt. Ein Feld ist erkundet, sobald
// ein Transportmittel es in Sichtweite hatte. Ein Gebiet ist erst sichtbar, wenn es entdeckt ist,
// dann aber ganz.
import { distanceToRect } from './footprint.js';

const cellSize = (game) => game.data.rules.fogCell;

export function initFog(game) {
  const size = cellSize(game);
  const cols = Math.ceil(game.world.width / size);
  const rows = Math.ceil(game.world.height / size);
  game.fog = { cols, rows, explored: new Uint8Array(cols * rows) };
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
  // Nebel gibt es nur auf der Seekarte; ausserhalb (Gebirge einer Landkarte) ist alles sichtbar.
  if (x >= game.world.width || y >= game.world.height) return !!tile;
  return isExplored(game, x, y);
}

// Für den Spielstand: erkundete Felder als Zeichenkette aus 0 und 1.
export const fogToString = (game) => game.fog.explored.join('');
export function fogFromString(game, text) {
  for (let i = 0; i < game.fog.explored.length; i++) game.fog.explored[i] = text[i] === '1' ? 1 : 0;
}
