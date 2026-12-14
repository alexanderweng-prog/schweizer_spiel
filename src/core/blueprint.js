// Kopieren mehrerer Gebäude: Ein Bauplan hält Gebäudetypen mit ihrer Lage relativ zur linken
// oberen Ecke. Er lässt sich drehen und an anderer Stelle wieder bauen (jedes Gebäude kostet normal).
import { buildingAt, canPlace, placeBuilding } from './game.js';
import { sizeOf } from './footprint.js';

// Alle Gebäude, die das Rechteck zwischen a und b berühren, werden ganz übernommen.
export function copyArea(game, a, b) {
  const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const found = new Set();
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) {
      const building = buildingAt(game, x, y);
      if (building) found.add(building);
    }
  }
  if (!found.size) return null;
  const list = [...found];
  const left = Math.min(...list.map((u) => u.x));
  const top = Math.min(...list.map((u) => u.y));
  const items = list.map((u) => ({ type: u.type, dx: u.x - left, dy: u.y - top, rotated: !!u.rotated }));
  return {
    w: Math.max(...list.map((u) => u.x + u.w)) - left,
    h: Math.max(...list.map((u) => u.y + u.h)) - top,
    items,
  };
}

// Dreht den Bauplan um 90° im Uhrzeigersinn.
export function rotateBlueprint(data, plan) {
  const items = plan.items.map((item) => {
    const { h } = sizeOf(data.buildingById[item.type], item.rotated);
    return { type: item.type, dx: plan.h - item.dy - h, dy: item.dx, rotated: !item.rotated };
  });
  return { w: plan.h, h: plan.w, items };
}

// Prüft jedes Gebäude des Bauplans an der Stelle (x, y): [{ x, y, w, h, ok, reason }].
export function checkBlueprint(game, plan, x, y) {
  return plan.items.map((item) => {
    const { w, h } = sizeOf(game.data.buildingById[item.type], item.rotated);
    const check = canPlace(game, item.type, x + item.dx, y + item.dy, item.rotated);
    return { x: x + item.dx, y: y + item.dy, w, h, ok: check.ok, reason: check.reason };
  });
}

// Baut, was möglich ist. Wege zuerst, damit sie nicht an Geldmangel scheitern.
export function placeBlueprint(game, plan, x, y) {
  const order = [...plan.items].sort((a, b) => !!game.data.buildingById[b.type].road - !!game.data.buildingById[a.type].road);
  let placed = 0;
  const reasons = [];
  for (const item of order) {
    const result = placeBuilding(game, item.type, x + item.dx, y + item.dy, item.rotated);
    if (result.ok) placed++;
    else reasons.push(result.reason);
  }
  return { placed, failed: reasons.length, reason: reasons[0] };
}
