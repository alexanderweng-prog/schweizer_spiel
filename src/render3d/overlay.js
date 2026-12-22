// Alles, was über der 3D-Szene liegt: Auswahl, Reichweiten, Bauvorschau, Marker, Balken. Gezeichnet auf das 2D-Canvas
// (#map), das durchsichtig über dem 3D-Bild liegt; Punkte rechnet `project(x, y, höhe)` um.
import { defenseRadius } from '../core/events.js';
import { serviceRadius } from '../core/services.js';
import { wellbeingRadius } from '../core/wellbeing.js';
import { MARKER } from '../render/mapRenderer.js';

const MARKER_SIGN = { notConnected: '!', idle: '…', ready: '▲', paused: '❚❚', fire: '🔥', animals: '🐾' };
const GRID_RADIUS = 7; // Kachelraster rund um den Mauszeiger beim Bauen

export function drawOverlay(ctx, { game, data, ui, project, ground, zoom, ships }) {
  const onGround = (x, y) => project(x, y, Math.max(0, ground.heightAt(x, y)) + 0.03);
  const trace = (points, closed = true) => {
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    if (closed) ctx.closePath();
  };
  const stroke = (color, width, dash = []) => {
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const fill = (color) => { ctx.fillStyle = color; ctx.fill(); };
  // Rechteck auf dem Gelände, jede Kachelkante einzeln
  const rect = ({ x, y, w = 1, h = 1 }) => {
    const points = [];
    for (let i = 0; i < w; i++) points.push(onGround(x + i, y));
    for (let i = 0; i < h; i++) points.push(onGround(x + w, y + i));
    for (let i = w; i > 0; i--) points.push(onGround(x + i, y + h));
    for (let i = h; i > 0; i--) points.push(onGround(x, y + i));
    trace(points);
  };
  // Abgerundetes Rechteck im Abstand r um die Grundfläche (r um die Kachelmitten, wie in den Regeln)
  const range = (a, radius) => {
    const r = radius + 0.5;
    const corners = [[a.x + a.w - 0.5, a.y + a.h - 0.5], [a.x + 0.5, a.y + a.h - 0.5], [a.x + 0.5, a.y + 0.5], [a.x + a.w - 0.5, a.y + 0.5]];
    trace(corners.flatMap(([cx, cy], q) => Array.from({ length: 9 }, (_, i) => {
      const angle = ((q + i / 8) * Math.PI) / 2;
      return onGround(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    })));
    stroke('rgba(255,255,255,0.85)', 2);
  };
  const protection = (a, radius, harmful = false) => {
    trace(Array.from({ length: 48 }, (_, i) => onGround(a.x + a.w / 2 + Math.cos((i * Math.PI) / 24) * radius, a.y + a.h / 2 + Math.sin((i * Math.PI) / 24) * radius)));
    fill(harmful ? 'rgba(230, 80, 60, 0.14)' : 'rgba(120, 190, 255, 0.14)');
    stroke(harmful ? 'rgba(240, 120, 100, 0.95)' : 'rgba(180, 220, 255, 0.95)', 2, [8, 5]);
  };
  const sameType = (type, radius) => { for (const b of game.buildings) if (b.type === type) protection(b, radius); };
  const bar = (p, width, share, color) => {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(p.x - width / 2 - 1, p.y - 1, width + 2, 6);
    ctx.fillStyle = color;
    ctx.fillRect(p.x - width / 2, p.y, width * Math.max(0, Math.min(1, share)), 4);
  };

  // Gebietsweite Ereignisse als Schleier
  for (const ev of game.events) {
    const t = ev.territoryId && game.world.territories.find((x) => x.id === ev.territoryId);
    if (!t) continue;
    trace([[0, 0], [t.width, 0], [t.width, t.height], [0, t.height]].map(([dx, dy]) => project(t.x + dx, t.y + dy, 0)));
    fill(ev.type === 'storm' ? 'rgba(60, 70, 90, 0.35)' : 'rgba(150, 120, 40, 0.18)');
  }

  if (ui.tool && ui.hover && zoom >= 12) {
    for (let y = ui.hover.y - GRID_RADIUS; y <= ui.hover.y + GRID_RADIUS; y++) {
      for (let x = ui.hover.x - GRID_RADIUS; x <= ui.hover.x + GRID_RADIUS; x++) {
        const away = Math.hypot(x - ui.hover.x, y - ui.hover.y);
        if (away > GRID_RADIUS) continue;
        rect({ x, y });
        stroke(`rgba(255,255,255,${0.32 * (1 - away / GRID_RADIUS)})`, 1);
      }
    }
  }

  // Marker als runde Zeichen über dem Gebäude, Balken auf Baustellen
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of game.buildings) {
    const marker = ui.markers.get(b);
    if ((!marker && !b.site) || zoom < 7) continue;
    const p = project(b.x + b.w / 2, b.y + b.h / 2, ground.baseOf(b) + (b.site ? 1.1 : 1.7));
    if (p.x < -50 || p.y < -50 || p.x > ctx.canvas.clientWidth + 50 || p.y > ctx.canvas.clientHeight + 50) continue;
    if (b.site) {
      const sum = (goods) => Object.values(goods).reduce((a, n) => a + n, 0);
      const need = sum(b.site.goods);
      const building = b.site.progress > 0;
      bar({ x: p.x, y: p.y + 12 }, zoom * 1.2, building ? b.site.progress : need ? sum(b.site.delivered) / need : 1, building ? '#57cc99' : '#e09a4a');
    }
    if (!marker) continue;
    const r = Math.min(11, Math.max(5, zoom * 0.3));
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    fill(MARKER[marker]);
    stroke('rgba(20,30,40,0.75)', 1.5);
    if (r < 8) continue;
    ctx.fillStyle = marker === 'ready' || marker === 'idle' || marker === 'paused' ? '#20303c' : '#ffffff';
    ctx.font = `bold ${Math.round(r * (marker === 'paused' ? 0.8 : 1.25))}px system-ui, sans-serif`;
    ctx.fillText(MARKER_SIGN[marker], p.x, p.y + 0.5);
  }

  // Fahrweg, Patrouille und Begleitschutz des gewählten Schiffs
  const selected = ui.selectedTransport;
  const place = (t) => ships.positionOf(t) || t;
  const water = (x, y) => project(x, y, 0.05);
  if (selected?.path.length) {
    const from = place(selected);
    trace([water(from.x, from.y), ...selected.path.map((p) => water(p.x + 0.5, p.y + 0.5))], false);
    stroke('rgba(255,255,255,0.75)', 2, [6, 6]);
  }
  if (selected?.patrol) {
    const points = selected.patrol.points.map((p) => water(p.x + 0.5, p.y + 0.5));
    trace(points, points.length > 2);
    stroke('rgba(255, 209, 102, 0.9)', 2, [4, 6]);
    for (const p of points) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); fill('#ffd166'); }
  }
  const escorted = selected?.escortId != null && game.transports.find((t) => t.id === selected.escortId);
  if (escorted) {
    trace([selected, escorted].map((t) => water(place(t).x, place(t).y)), false);
    stroke('rgba(120, 200, 255, 0.9)', 2);
  }
  const inGroup = (t) => !!ui.shipGroup?.includes(t.id) || (selected?.fleetId != null && t.fleetId === selected.fleetId);
  for (const { transport: t, type, x, y, length } of ships.visible()) {
    const ring = type.enemy ? '#e63946' : t === selected || inGroup(t) ? '#ffffff' : null;
    if (ring) {
      trace(Array.from({ length: 28 }, (_, i) => water(x + Math.cos((i * Math.PI) / 14) * length * 0.7, y + Math.sin((i * Math.PI) / 14) * length * 0.7)));
      stroke(ring, 2);
    }
    if (t.hull != null && t.hull < type.hull) {
      const share = t.hull / type.hull;
      bar(project(x, y, length), Math.max(18, length * zoom * 0.8), share, share > 0.5 ? '#5cc46a' : share > 0.25 ? '#f4a261' : '#e63946');
    }
  }
  for (const s of game.shots) {
    const [a, b] = [project(s.from.x, s.from.y, 0.4), project(s.to.x, s.to.y, 0.4)];
    trace([a, b], false);
    stroke('rgba(255, 230, 150, 0.9)', 2);
    ctx.beginPath();
    ctx.arc(b.x, b.y, Math.max(3, zoom * 0.25), 0, Math.PI * 2);
    fill('rgba(255, 140, 40, 0.9)');
  }

  if (ui.selected) {
    const b = ui.selected;
    rect(b);
    stroke('#ffffff', 3);
    const near = data.buildingById[b.type].nearResource;
    if (near) range(b, near.radius);
    const guard = defenseRadius(data, b.type);
    if (guard) protection(b, guard);
    const reach = wellbeingRadius(game, b.type);
    if (reach) protection(b, reach, !data.buildingById[b.type].wellbeing);
    const serves = serviceRadius(game, b.type);
    if (serves) protection(b, serves);
  }

  const previewColor = (ok) => (ok ? 'rgba(80, 220, 120, 0.45)' : 'rgba(230, 57, 70, 0.5)');
  if (ui.area) {
    rect(ui.area);
    fill('rgba(255, 209, 102, 0.25)');
    stroke('#ffd166', 2);
  } else if (ui.preview) {
    const p = ui.preview;
    for (const part of p.parts || [p]) { rect(part); fill(previewColor(part.ok)); }
    if (p.parts) return;
    if (p.radius) range(p, p.radius);
    if (p.defense) { sameType(p.type, p.defense); protection(p, p.defense); }
    const reach = wellbeingRadius(game, p.type);
    if (reach) {
      const harmful = !data.buildingById[p.type].wellbeing;
      if (!harmful) sameType(p.type, reach);
      protection(p, reach, harmful);
    }
    const serves = serviceRadius(game, p.type);
    if (serves) { sameType(p.type, serves); protection(p, serves); }
  } else if (ui.hover) {
    rect(ui.hover);
    stroke('rgba(255,255,255,0.8)', 2);
  }
}
