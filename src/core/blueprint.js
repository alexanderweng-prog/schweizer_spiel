// Kopieren mehrerer Gebäude: Ein Bauplan hält Gebäudetypen mit ihrer Lage relativ zur linken
// oberen Ecke. Er lässt sich drehen und an anderer Stelle wieder bauen (jedes Gebäude kostet normal).
import { buildingAt, canPlace, costAt, immediateCost, placeBuilding } from './game.js';
import { sizeOf } from './footprint.js';

// Alle Gebäude, die das Rechteck zwischen a und b berühren, werden ganz übernommen (ausser dem Hafen,
// den es pro Insel nur einmal gibt).
export function copyArea(game, a, b) {
  const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const found = new Set();
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) {
      const building = buildingAt(game, x, y);
      if (building && !game.data.buildingById[building.type].harbor) found.add(building);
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

// Baureihenfolge: Wege zuerst, damit sie nicht an Geldmangel scheitern.
const buildOrder = (data, plan) => [...plan.items].sort((a, b) => !!data.buildingById[b.type].road - !!data.buildingById[a.type].road);

// Gesamtkosten aller Gebäude des Bauplans.
export function blueprintCost(data, plan) {
  const total = {};
  for (const item of plan.items) {
    for (const [id, n] of Object.entries(data.buildingById[item.type].cost)) total[id] = (total[id] || 0) + n;
  }
  return total;
}

// Prüft jedes Gebäude des Bauplans an der Stelle (x, y): [{ x, y, w, h, ok, reason }].
// Das Material wird der Reihe nach abgezogen: Reicht es nicht für alle, sind die letzten rot.
export function checkBlueprint(game, plan, x, y) {
  let coins = game.coins;
  const left = new Map(); // Vorrat (bzw. Schiffsladung) → noch verfügbare Mengen
  return buildOrder(game.data, plan).map((item) => {
    const type = game.data.buildingById[item.type];
    const { w, h } = sizeOf(type, item.rotated);
    const check = canPlace(game, item.type, x + item.dx, y + item.dy, item.rotated);
    const part = { x: x + item.dx, y: y + item.dy, w, h, ok: check.ok, reason: check.reason };
    if (!check.ok) return part;
    if (!left.has(check.goods)) left.set(check.goods, { ...check.goods });
    const goods = left.get(check.goods);
    const have = (id) => (id === 'coins' ? coins : goods[id] || 0);
    const cost = immediateCost(game, type, game.tileAt(part.x, part.y).territory.id, costAt(game, type, part.x, part.y, item.rotated));
    if (Object.entries(cost).some(([id, n]) => have(id) < n)) {
      return { ...part, ok: false, reason: 'Material reicht nicht für alle Gebäude' };
    }
    for (const [id, n] of Object.entries(cost)) {
      if (id === 'coins') coins -= n;
      else goods[id] -= n;
    }
    return part;
  });
}

// Baut, was möglich ist.
export function placeBlueprint(game, plan, x, y) {
  let placed = 0;
  const reasons = [];
  for (const item of buildOrder(game.data, plan)) {
    const result = placeBuilding(game, item.type, x + item.dx, y + item.dy, item.rotated);
    if (result.ok) placed++;
    else reasons.push(result.reason);
  }
  return { placed, failed: reasons.length, reason: reasons[0] };
}
