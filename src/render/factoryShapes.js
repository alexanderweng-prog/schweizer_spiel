// Formen für Bäckerei, Giesserei, Schmiede und die Fabriken der Industrialisierung.
// Gleiche Aufrufweise wie in buildingShapes.js: (ctx, color, x, y, w, h, s, phase).
import { circle, gableRoof, line, shade, yard } from './sprites.js';

const GROUND = '#a89f80';
const GLOW = '#ff8c1a';

// Schornstein mit Rauch (Rauch nur, wenn phase > 0, also der Betrieb läuft)
function chimney(ctx, cx, top, s, phase, height = 0.7) {
  const cw = s * 0.3;
  ctx.fillStyle = '#5a3d30';
  ctx.fillRect(cx - cw / 2, top - s * 0.2, cw, s * height);
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(cx - cw / 2, top - s * 0.2, cw, s * 0.1);
  if (phase <= 0) return;
  for (let i = 0; i < 3; i++) {
    const t = (phase + i / 3) % 1;
    circle(ctx, cx + t * s * 0.5, top - s * (0.3 + t * 0.9), s * (0.12 + t * 0.15), `rgba(200,200,200,${0.5 * (1 - t)})`);
  }
}

// Fabrikhalle mit Sheddach (Sägezahn), oben im Grundstück; unten bleibt Platz für ein Erkennungszeichen.
// Gibt den freien Hof unten zurück: { x, y, w, h }.
function factory(ctx, color, x, y, w, h, s, phase, roofShare = h < 2.5 * s ? 0.48 : 0.6) {
  yard(ctx, GROUND, x, y, w, h, s);
  const rh = h * roofShare;
  const teeth = Math.max(2, Math.round(w / (s * 0.7)));
  const tw = w / teeth;
  for (let i = 0; i < teeth; i++) {
    ctx.fillStyle = shade(color, -0.15);
    ctx.fillRect(x + i * tw, y, tw, rh);
    ctx.fillStyle = shade(color, 0.18);
    ctx.fillRect(x + i * tw, y, tw * 0.55, rh);
    ctx.fillStyle = 'rgba(170,210,230,0.8)';
    ctx.fillRect(x + i * tw + tw * 0.55, y + rh * 0.1, Math.max(1, tw * 0.08), rh * 0.8);
  }
  ctx.strokeStyle = shade(color, -0.45);
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.strokeRect(x, y, w, rh);
  chimney(ctx, x + w - s * 0.35, y + s * 0.15, s, phase);
  return { x, y: y + rh, w, h: h - rh };
}

// Mittelpunkt und Grösse des Hofs für ein Zeichen
const spot = (area, s) => ({ cx: area.x + area.w / 2, cy: area.y + area.h / 2, r: Math.min(area.h * 0.42, area.w * 0.3, s * 0.6) });

// Kleine Erkennungszeichen im Hof
const EMBLEM = {
  gear(ctx, { cx, cy, r }, s) {
    ctx.fillStyle = '#6b7280';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillRect(cx + Math.cos(a) * r * 0.85 - r * 0.18, cy + Math.sin(a) * r * 0.85 - r * 0.18, r * 0.36, r * 0.36);
    }
    circle(ctx, cx, cy, r * 0.8, '#6b7280');
    circle(ctx, cx, cy, r * 0.3, '#d1d5db');
  },
  furnace(ctx, { cx, cy, r }) {
    circle(ctx, cx, cy, r, '#7a4a30');
    circle(ctx, cx, cy, r * 0.6, GLOW);
    circle(ctx, cx, cy, r * 0.3, '#ffe08a');
  },
  window(ctx, { cx, cy, r }, s) {
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(cx - r, cy - r * 0.8, r * 2, r * 1.6);
    ctx.fillStyle = '#bfe3f2';
    ctx.fillRect(cx - r * 0.85, cy - r * 0.65, r * 1.7, r * 1.3);
    line(ctx, '#8b5a2b', Math.max(1, s * 0.05), [[cx, cy - r * 0.8], [cx, cy + r * 0.8]]);
    line(ctx, '#8b5a2b', Math.max(1, s * 0.05), [[cx - r, cy], [cx + r, cy]]);
  },
  cloth(ctx, { cx, cy, r }) {
    for (const [dx, col] of [[-0.9, '#4a6fa5'], [0, '#c0603a'], [0.9, '#6b8e4e']]) {
      ctx.fillStyle = col;
      ctx.fillRect(cx + dx * r - r * 0.4, cy - r * 0.8, r * 0.8, r * 1.6);
      circle(ctx, cx + dx * r, cy - r * 0.8, r * 0.4, shade(col, 0.25));
    }
  },
  pot(ctx, { cx, cy, r }) {
    circle(ctx, cx, cy, r, '#3a3a3a');
    circle(ctx, cx, cy, r * 0.75, '#e8d9a0');
  },
  soap(ctx, { cx, cy, r }) {
    for (const [dx, col] of [[-0.6, '#d9c2e6'], [0.6, '#f0e6c8']]) {
      ctx.fillStyle = col;
      ctx.fillRect(cx + dx * r - r * 0.5, cy - r * 0.4, r, r * 0.8);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.strokeRect(cx + dx * r - r * 0.5, cy - r * 0.4, r, r * 0.8);
    }
  },
  ingots(ctx, { cx, cy, r }, s, color) {
    for (const [dx, dy] of [[-0.55, 0.25], [0.55, 0.25], [0, -0.3]]) {
      ctx.fillStyle = color;
      ctx.fillRect(cx + dx * r - r * 0.5, cy + dy * r - r * 0.25, r, r * 0.5);
      ctx.strokeStyle = shade(color, -0.45);
      ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.strokeRect(cx + dx * r - r * 0.5, cy + dy * r - r * 0.25, r, r * 0.5);
    }
  },
  glasses(ctx, { cx, cy, r }, s) {
    ctx.strokeStyle = '#3a3a3a';
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.fillStyle = 'rgba(190,225,240,0.9)';
    for (const dx of [-0.55, 0.55]) {
      ctx.beginPath();
      ctx.arc(cx + dx * r, cy, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    line(ctx, '#3a3a3a', Math.max(1, s * 0.06), [[cx - r * 0.13, cy], [cx + r * 0.13, cy]]);
  },
  coil(ctx, { cx, cy, r }, s) {
    ctx.strokeStyle = '#c87533';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const px = cx - r + t * 2 * r;
      const py = cy + Math.sin(t * Math.PI * 8) * r * 0.4;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.stroke();
  },
  bulb(ctx, { cx, cy, r }) {
    circle(ctx, cx, cy - r * 0.2, r * 0.7, '#ffe680');
    circle(ctx, cx - r * 0.2, cy - r * 0.4, r * 0.2, '#fffbe0');
    ctx.fillStyle = '#7a7a7a';
    ctx.fillRect(cx - r * 0.3, cy + r * 0.45, r * 0.6, r * 0.45);
  },
  clock(ctx, { cx, cy, r }, s) {
    circle(ctx, cx, cy, r, '#c9a227');
    circle(ctx, cx, cy, r * 0.8, '#fbf6e4');
    line(ctx, '#333', Math.max(1, s * 0.05), [[cx, cy], [cx, cy - r * 0.6]]);
    line(ctx, '#333', Math.max(1, s * 0.05), [[cx, cy], [cx + r * 0.45, cy]]);
  },
  // Ring mit Perle (Goldschmiede)
  ring(ctx, { cx, cy, r }, s) {
    ctx.strokeStyle = '#e0b52b';
    ctx.lineWidth = Math.max(1, r * 0.28);
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.15, r * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    circle(ctx, cx, cy - r * 0.5, r * 0.32, '#f4efe6');
    circle(ctx, cx - r * 0.1, cy - r * 0.6, r * 0.1, '#ffffff');
  },
  needle(ctx, { cx, cy, r }, s) {
    ctx.fillStyle = '#2f3e46';
    ctx.fillRect(cx - r, cy, r * 2, r * 0.45);
    ctx.fillRect(cx + r * 0.5, cy - r * 0.8, r * 0.4, r * 0.9);
    ctx.fillRect(cx - r * 0.6, cy - r * 0.8, r * 1.5, r * 0.35);
    line(ctx, '#cfd8dc', Math.max(1, s * 0.04), [[cx - r * 0.45, cy - r * 0.45], [cx - r * 0.45, cy + r * 0.1]]);
  },
};

// Fabrik mit Erkennungszeichen; color2 = Farbe für Barren
const withEmblem = (emblem, color2) => (ctx, color, x, y, w, h, s, phase) => {
  const area = factory(ctx, color, x, y, w, h, s, phase);
  EMBLEM[emblem](ctx, spot(area, s), s, color2 || color);
};

export const FACTORY_SHAPES = {
  // Bäckerei: Haus mit gemauertem Ofen und Brotlaiben
  bakery(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w * 0.58, h * 0.55);
    const ox = x + w * 0.78;
    const oy = y + h * 0.35;
    circle(ctx, ox, oy, s * 0.36, '#9c4f2a');
    circle(ctx, ox, oy, s * 0.18, phase > 0 ? GLOW : '#3a2a20');
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#d29a52';
      ctx.beginPath();
      ctx.ellipse(x + w * (0.22 + i * 0.22), y + h * 0.82, s * 0.2, s * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      line(ctx, '#8b5a2b', Math.max(1, s * 0.03), [[x + w * (0.22 + i * 0.22) - s * 0.08, y + h * 0.82], [x + w * (0.22 + i * 0.22) + s * 0.08, y + h * 0.82]]);
    }
  },

  // Giesserei: Halle, hoher Schornstein, glühender Tiegel und Stahlbarren
  foundry(ctx, color, x, y, w, h, s, phase) {
    const area = factory(ctx, color, x, y, w, h, s, phase, 0.55);
    circle(ctx, area.x + area.w * 0.28, area.y + area.h * 0.5, Math.min(area.h * 0.38, s * 0.45), '#4a4a4a');
    circle(ctx, area.x + area.w * 0.28, area.y + area.h * 0.5, Math.min(area.h * 0.24, s * 0.28), GLOW);
    EMBLEM.ingots(ctx, { cx: area.x + area.w * 0.7, cy: area.y + area.h * 0.5, r: Math.min(area.h * 0.35, s * 0.4) }, s, '#9aa0a6');
  },

  // Schmiede: Werkstatt mit Esse (Glut) und Amboss
  smithy(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.5);
    chimney(ctx, x + w * 0.22, y + s * 0.2, s, phase, 0.5);
    const ay = y + h * 0.75;
    const ax = x + w * 0.35;
    ctx.fillStyle = '#2f2f2f';
    ctx.beginPath();
    ctx.moveTo(ax - s * 0.4, ay - s * 0.12);
    ctx.lineTo(ax + s * 0.3, ay - s * 0.12);
    ctx.lineTo(ax + s * 0.15, ay + s * 0.05);
    ctx.lineTo(ax + s * 0.15, ay + s * 0.22);
    ctx.lineTo(ax - s * 0.25, ay + s * 0.22);
    ctx.lineTo(ax - s * 0.25, ay + s * 0.05);
    ctx.closePath();
    ctx.fill();
    circle(ctx, x + w * 0.75, ay, s * 0.26, '#5a3d30');
    circle(ctx, x + w * 0.75, ay, s * 0.14, phase > 0 ? GLOW : '#3a2a20');
  },

  machineFactory: withEmblem('gear'),
  glassworks: withEmblem('furnace'),
  windowMaker: withEmblem('window'),
  weavingMill: withEmblem('cloth'),
  tallowWorks: withEmblem('pot'),
  soapWorks: withEmblem('soap'),
  brassWorks: withEmblem('ingots', '#c9a227'),
  glassesFactory: withEmblem('glasses'),
  filamentFactory: withEmblem('coil'),
  bulbFactory: withEmblem('bulb'),
  goldSmelter: withEmblem('ingots', '#e0b52b'),
  watchmaker: withEmblem('clock'),
  sewingFactory: withEmblem('needle'),
  goldsmith: withEmblem('ring'),

  // Betonwerk: Halle, runde Zementsilos und Mischtrommel
  concreteWorks(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, GROUND, x, y, w, h, s);
    const area = factory(ctx, color, x, y, w * 0.62, h, s, phase, 0.6);
    for (const [fx, fy] of [[0.81, 0.22], [0.81, 0.5]]) {
      circle(ctx, x + w * fx, y + h * fy, Math.min(w * 0.15, s * 0.55), '#b8b8b8');
      circle(ctx, x + w * fx - s * 0.1, y + h * fy - s * 0.1, Math.min(w * 0.06, s * 0.2), '#e2e2e2');
    }
    ctx.fillStyle = '#8e8e8e';
    ctx.fillRect(x + w * 0.66, y + h * 0.72, w * 0.3, h * 0.18);
    ctx.fillStyle = '#6e6e6e';
    ctx.fillRect(x + w * 0.66 + w * 0.3 * ((phase * 4) % 1) * 0.7, y + h * 0.72, w * 0.06, h * 0.18);
    EMBLEM.ingots(ctx, spot(area, s), s, '#9aa0a6');
  },
};
