// Eigene Formen für die wichtigsten Gebäude (Feld `look` in data/buildings.json), nur mit Canvas-Befehlen.
// (x, y) linke obere Ecke in Pixeln, w/h Grösse in Pixeln, s Kachelgrösse, phase 0..1 für Bewegung (0 = steht still).
import { circle, gableRoof, line, shade, yard } from './sprites.js';
import { FACTORY_SHAPES } from './factoryShapes.js';
import { CARIBBEAN_SHAPES } from './caribbeanShapes.js';
import { PUBLIC_SHAPES } from './publicShapes.js';

const WOOD = '#8b5a2b';
const PLANK = '#b08250';
const DARK = 'rgba(0,0,0,0.55)';

// Holzstapel: Stammenden mit Jahresringen
function logs(ctx, x, y, s, count) {
  const r = s * 0.13;
  for (let i = 0; i < count; i++) {
    const cx = x + r + (i % 3) * r * 1.9 + (Math.floor(i / 3) % 2) * r;
    const cy = y + r + Math.floor(i / 3) * r * 1.7;
    circle(ctx, cx, cy, r, '#c49a6c');
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// Fass von oben: Kreis mit Reifen
function barrel(ctx, cx, cy, r, s) {
  circle(ctx, cx, cy, r, '#9a6a3a');
  ctx.strokeStyle = '#3d2a17';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
  ctx.stroke();
}

// Kiste mit Kreuz
function crate(ctx, x, y, size, s) {
  ctx.fillStyle = PLANK;
  ctx.fillRect(x, y, size, size);
  line(ctx, '#5a3a1a', Math.max(1, s * 0.04), [[x, y], [x + size, y + size]]);
  line(ctx, '#5a3a1a', Math.max(1, s * 0.04), [[x + size, y], [x, y + size]]);
  ctx.strokeStyle = '#5a3a1a';
  ctx.strokeRect(x, y, size, size);
}

// Kuh von oben: weisser Körper mit Flecken, dunkler Kopf
function cow(ctx, cx, cy, s) {
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.26, s * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  circle(ctx, cx - s * 0.06, cy - s * 0.03, s * 0.07, '#7a4a2a');
  circle(ctx, cx + s * 0.1, cy + s * 0.05, s * 0.05, '#7a4a2a');
  circle(ctx, cx + s * 0.3, cy, s * 0.08, '#5a3a22');
}

// Käselaib von oben: gelbe Scheibe mit Rinde, ein Stück fehlt
function cheese(ctx, cx, cy, r, s) {
  ctx.fillStyle = '#e8c547';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, 0.35, Math.PI * 2 - 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b08a1e';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();
  circle(ctx, cx - r * 0.35, cy - r * 0.2, r * 0.12, '#c9a32e');
  circle(ctx, cx - r * 0.1, cy + r * 0.4, r * 0.1, '#c9a32e');
}

const SHAPES = {
  ...FACTORY_SHAPES,
  ...CARIBBEAN_SHAPES,
  ...PUBLIC_SHAPES,
  // Windmühle: runder Turm, vier Flügel (drehen sich, solange gemahlen wird)
  mill(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.24;
    circle(ctx, cx + s * 0.1, cy + s * 0.1, r, 'rgba(0,0,0,0.3)');
    circle(ctx, cx, cy, r, color);
    circle(ctx, cx - r * 0.3, cy - r * 0.3, r * 0.4, shade(color, 0.3));
    const len = Math.min(w, h) * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4 + phase * Math.PI * 2);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#f2ead3';
      ctx.fillRect(r * 0.2, -s * 0.12, len, s * 0.24);
      ctx.strokeStyle = '#5a4a30';
      ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.strokeRect(r * 0.2, -s * 0.12, len, s * 0.24);
    }
    ctx.restore();
    circle(ctx, cx, cy, s * 0.1, '#3d2a17');
  },

  // Mine: Halde in Erzfarbe, dunkler Stolleneingang mit Holzrahmen, Schienen und Lore
  mine(ctx, color, x, y, w, h, s) {
    ctx.fillStyle = '#7d7468';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = shade('#7d7468', -0.2);
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.55);
    ctx.lineTo(x + w * 0.5, y + h * 0.05);
    ctx.lineTo(x + w, y + h * 0.55);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x, y);
    ctx.fill();
    const ex = x + w * 0.5;
    const ey = y + h * 0.5;
    const er = Math.min(w, h) * 0.2;
    ctx.fillStyle = WOOD;
    ctx.beginPath();
    ctx.arc(ex, ey, er * 1.3, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.beginPath();
    ctx.arc(ex, ey, er, Math.PI, 0);
    ctx.fill();
    const rail = Math.max(1, s * 0.05);
    line(ctx, '#3a3a3a', rail, [[ex - er * 0.5, ey], [ex - er * 0.5, y + h]]);
    line(ctx, '#3a3a3a', rail, [[ex + er * 0.5, ey], [ex + er * 0.5, y + h]]);
    ctx.fillStyle = '#4a4a4a';
    ctx.fillRect(ex - er * 0.7, y + h * 0.68, er * 1.4, h * 0.16);
    ctx.fillStyle = color;
    ctx.fillRect(ex - er * 0.55, y + h * 0.7, er * 1.1, h * 0.08);
  },

  // Grube: abgestufte Vertiefung in der Farbe des Abbaus, Leiter am Rand
  pit(ctx, color, x, y, w, h, s) {
    yard(ctx, '#9b8e6a', x, y, w, h, s);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = shade(color, -0.15 * i);
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w * (0.42 - i * 0.11), h * (0.36 - i * 0.09), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const lx = x + w * 0.78;
    line(ctx, WOOD, Math.max(1, s * 0.05), [[lx, y + h * 0.2], [lx - w * 0.15, y + h * 0.5]]);
    line(ctx, WOOD, Math.max(1, s * 0.05), [[lx + s * 0.15, y + h * 0.25], [lx - w * 0.15 + s * 0.15, y + h * 0.55]]);
  },

  // Fischer: Hütte, Steg aus Planken, Netz zum Trocknen
  fisher(ctx, color, x, y, w, h, s) {
    yard(ctx, '#d9c58b', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w * 0.5, h * 0.45);
    ctx.fillStyle = PLANK;
    ctx.fillRect(x + w * 0.62, y + h * 0.05, w * 0.25, h * 0.9);
    for (let i = 1; i < 6; i++) line(ctx, '#6b4423', Math.max(1, s * 0.03), [[x + w * 0.62, y + h * (0.05 + i * 0.15)], [x + w * 0.87, y + h * (0.05 + i * 0.15)]]);
    const nx = x + w * 0.1;
    const ny = y + h * 0.6;
    const nw = w * 0.42;
    const nh = h * 0.3;
    ctx.strokeStyle = 'rgba(240,240,240,0.85)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      ctx.moveTo(nx + (nw * i) / 4, ny);
      ctx.lineTo(nx + (nw * i) / 4, ny + nh);
      ctx.moveTo(nx, ny + (nh * i) / 4);
      ctx.lineTo(nx + nw, ny + (nh * i) / 4);
    }
    ctx.stroke();
  },

  // Holzfäller: Hütte, Holzstapel, Hackklotz
  woodcutter(ctx, color, x, y, w, h, s) {
    yard(ctx, '#7a8f4a', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w * 0.55, h * 0.5);
    logs(ctx, x + w * 0.1, y + h * 0.62, s, 5);
    circle(ctx, x + w * 0.8, y + h * 0.3, s * 0.18, '#a0703f');
    line(ctx, '#555', Math.max(1, s * 0.06), [[x + w * 0.72, y + h * 0.2], [x + w * 0.88, y + h * 0.38]]);
  },

  // Sägewerk: Halle, langer Stamm und Kreissäge
  sawmill(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.45);
    ctx.fillStyle = '#c49a6c';
    ctx.fillRect(x + w * 0.08, y + h * 0.66, w * 0.84, h * 0.14);
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.strokeRect(x + w * 0.08, y + h * 0.66, w * 0.84, h * 0.14);
    const cx = x + w * 0.6;
    const cy = y + h * 0.73;
    circle(ctx, cx, cy, s * 0.26, '#c8ccd0');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(phase * Math.PI * 2);
    line(ctx, '#6a6e72', Math.max(1, s * 0.04), [[-s * 0.26, 0], [s * 0.26, 0]]);
    line(ctx, '#6a6e72', Math.max(1, s * 0.04), [[0, -s * 0.26], [0, s * 0.26]]);
    ctx.restore();
  },

  // Brauerei und Brennerei: Halle mit Fässern, Brennerei zusätzlich mit Kupferkessel
  brewery(ctx, color, x, y, w, h, s) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.55);
    const r = s * 0.22;
    for (let i = 0; i < 3; i++) barrel(ctx, x + w * 0.2 + i * r * 2.3, y + h * 0.8, r, s);
  },
  distillery(ctx, color, x, y, w, h, s) {
    SHAPES.brewery(ctx, color, x, y, w, h, s);
    const cx = x + w * 0.72;
    const cy = y + h * 0.3;
    circle(ctx, cx, cy, s * 0.4, '#b87333');
    circle(ctx, cx - s * 0.12, cy - s * 0.12, s * 0.14, '#e0a070');
    line(ctx, '#7a4a20', Math.max(1, s * 0.08), [[cx, cy], [cx - w * 0.35, cy - s * 0.1]]);
  },

  // Alp: Weide mit Zaun, Hütte und Kühen
  alp(ctx, color, x, y, w, h, s) {
    ctx.fillStyle = '#9cc46a';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.setLineDash([s * 0.25, s * 0.12]);
    ctx.strokeRect(x + s * 0.08, y + s * 0.08, w - s * 0.16, h - s * 0.16);
    ctx.setLineDash([]);
    gableRoof(ctx, color, x + s * 0.25, y + s * 0.25, w * 0.42, h * 0.32);
    const cows = [[0.68, 0.32], [0.3, 0.72], [0.62, 0.7], [0.82, 0.55]];
    for (const [ox, oy] of cows) cow(ctx, x + w * ox, y + h * oy, s);
  },

  // Käserei: Haus mit Käselaiben im Hof
  cheeseDairy(ctx, color, x, y, w, h, s) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.5);
    const r = s * 0.24;
    for (let i = 0; i < 3; i++) cheese(ctx, x + w * 0.22 + i * r * 2.4, y + h * 0.78, r, s);
  },

  // Lager: Platz mit Kisten und Säcken. Ausbaustufen: mehr Kisten (1), dazu eine Fahne (2).
  warehouse(ctx, color, x, y, w, h, s, phase = 0, level = 0) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.5);
    const c = s * 0.38;
    crate(ctx, x + w * 0.12, y + h * 0.62, c, s);
    crate(ctx, x + w * 0.12 + c * 1.15, y + h * 0.62, c, s);
    if (level >= 1) {
      crate(ctx, x + w * 0.12 + c * 0.55, y + h * 0.62 - c * 0.9, c, s);
      circle(ctx, x + w * 0.62, y + h * 0.8, s * 0.16, '#d8c79a');
    }
    circle(ctx, x + w * 0.78, y + h * 0.76, s * 0.18, '#d8c79a');
    if (level >= 2) {
      line(ctx, '#3d2a17', Math.max(1, s * 0.05), [[x + w * 0.78, y + h * 0.6], [x + w * 0.78, y + h * 0.02]]);
      ctx.fillStyle = '#c1121f';
      ctx.fillRect(x + w * 0.78, y + h * 0.02, s * 0.34, s * 0.22);
    }
  },

  // Hafen: Kontor, Steg, Kran und Kisten
  harbor(ctx, color, x, y, w, h, s) {
    SHAPES.warehouse(ctx, color, x, y, w, h, s);
    line(ctx, '#3d2a17', Math.max(2, s * 0.08), [[x + w * 0.85, y + h * 0.9], [x + w * 0.85, y + h * 0.55], [x + w * 0.62, y + h * 0.5]]);
    line(ctx, '#888', Math.max(1, s * 0.02), [[x + w * 0.62, y + h * 0.5], [x + w * 0.62, y + h * 0.62]]);
  },

  // Werft: Helling mit Schiffsrippen
  shipyard(ctx, color, x, y, w, h, s) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    ctx.fillStyle = PLANK;
    ctx.fillRect(x + w * 0.15, y + h * 0.1, w * 0.7, h * 0.8);
    const cx = x + w / 2;
    line(ctx, '#5a3a1a', Math.max(2, s * 0.1), [[cx, y + h * 0.15], [cx, y + h * 0.85]]);
    for (let i = 0; i < 5; i++) {
      const yy = y + h * (0.22 + i * 0.14);
      const half = w * (0.25 - Math.abs(i - 2) * 0.05);
      ctx.strokeStyle = '#5a3a1a';
      ctx.lineWidth = Math.max(1, s * 0.06);
      ctx.beginPath();
      ctx.moveTo(cx - half, yy - s * 0.15);
      ctx.quadraticCurveTo(cx, yy + s * 0.2, cx + half, yy - s * 0.15);
      ctx.stroke();
    }
  },

  // Feuerwache: rotes Haus mit Glockenturm
  fireStation(ctx, color, x, y, w, h, s) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h - s * 0.2);
    const t = s * 0.6;
    const tx = x + w / 2 - t / 2;
    const ty = y + h / 2 - t / 2;
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(tx, ty, t, t);
    circle(ctx, tx + t / 2, ty + t / 2, t * 0.3, '#e0b52b');
  },

  // Schreibstube: Haus mit aufgeschlagenem Buch auf dem Hof
  study(ctx, color, x, y, w, h, s) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.55);
    const bx = x + w * 0.3;
    const by = y + h * 0.7;
    ctx.fillStyle = '#f5efe0';
    ctx.fillRect(bx, by, w * 0.4, h * 0.2);
    line(ctx, '#5a3a1a', Math.max(1, s * 0.04), [[bx + w * 0.2, by], [bx + w * 0.2, by + h * 0.2]]);
    ctx.strokeStyle = '#5a3a1a';
    ctx.strokeRect(bx, by, w * 0.4, h * 0.2);
  },
};

export const hasShape = (look) => !!SHAPES[look];

export function drawShape(ctx, look, color, x, y, w, h, s, phase = 0, level = 0) {
  const inset = s * 0.06;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(x + inset + s * 0.12, y + inset + s * 0.12, w - 2 * inset, h - 2 * inset);
  SHAPES[look](ctx, color, x + inset, y + inset, w - 2 * inset, h - 2 * inset, s, phase, level);
}

// Kleines Kürzel oben links (auf dem Dach), damit man Gebäude mit eigener Form trotzdem eindeutig erkennt.
export function drawBadge(ctx, text, x, y, s) {
  const size = Math.max(9, Math.round(s * 0.42));
  ctx.save();
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  const width = ctx.measureText(text).width + size * 0.5;
  ctx.fillStyle = DARK;
  ctx.fillRect(x + s * 0.12, y + s * 0.12, width, size * 1.3);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + s * 0.12 + size * 0.25, y + s * 0.12 + size * 0.65);
  ctx.restore();
}
