// Formen für die Karibik (Hütte, Plantagen, Zigarrenmanufaktur, Perlentaucher) und die Heimatbetriebe,
// die Karibik-Waren verarbeiten (Pulvermühle, Möbelschreinerei, Kaffeerösterei).
// Gleiche Aufrufweise wie in buildingShapes.js: (ctx, color, x, y, w, h, s, phase).
import { circle, gableRoof, line, shade, yard } from './sprites.js';

const SOIL = '#8a6a3e';
const SAND = '#d9c58b';
const THATCH = '#c9a35a';
const PLANK = '#b08250';

// Palmstrohdach von oben: Fläche mit Halmstrichen
function thatchRoof(ctx, x, y, w, h, s) {
  ctx.fillStyle = THATCH;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = shade(THATCH, -0.3);
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.beginPath();
  const step = Math.max(2, s * 0.18);
  for (let yy = y + step / 2; yy < y + h; yy += step) {
    ctx.moveTo(x, yy);
    ctx.lineTo(x + w, yy);
  }
  ctx.stroke();
  line(ctx, shade(THATCH, -0.45), Math.max(1, s * 0.06), [[x, y + h / 2], [x + w, y + h / 2]]);
  ctx.strokeStyle = shade(THATCH, -0.45);
  ctx.strokeRect(x, y, w, h);
}

// Fächer aus Blättern um einen Punkt (Palme, Bananenstaude, Tabak)
function leaves(ctx, cx, cy, r, color, count, s, width = 0.35) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5, r * 0.55, r * width * 0.55, a, 0, Math.PI * 2);
    ctx.fill();
  }
  circle(ctx, cx, cy, Math.max(1, s * 0.05), shade(color, -0.4));
}

// Pflanzen je Plantage, gezeichnet auf ein Raster im Feld
const PLANTS = {
  banana(ctx, cx, cy, r, s) {
    leaves(ctx, cx, cy, r, '#3f8f3a', 6, s, 0.4);
    circle(ctx, cx + r * 0.2, cy + r * 0.15, r * 0.22, '#f2d230');
  },
  tomato(ctx, cx, cy, r, s) {
    circle(ctx, cx, cy, r * 0.6, '#4f8f3a');
    circle(ctx, cx - r * 0.25, cy - r * 0.1, r * 0.2, '#d63a2a');
    circle(ctx, cx + r * 0.25, cy + r * 0.2, r * 0.2, '#d63a2a');
    line(ctx, '#6b4423', Math.max(1, s * 0.03), [[cx, cy - r * 0.8], [cx, cy + r * 0.8]]);
  },
  sugarcane(ctx, cx, cy, r, s) {
    for (const dx of [-0.35, 0, 0.35]) {
      line(ctx, '#7fae3f', Math.max(1, s * 0.07), [[cx + dx * r, cy - r * 0.9], [cx + dx * r, cy + r * 0.9]]);
      line(ctx, '#5c8a2a', Math.max(1, s * 0.03), [[cx + dx * r - r * 0.12, cy], [cx + dx * r + r * 0.12, cy]]);
    }
  },
  tobacco(ctx, cx, cy, r, s) {
    leaves(ctx, cx, cy, r, '#6f9a3a', 4, s, 0.7);
  },
  cotton(ctx, cx, cy, r, s) {
    circle(ctx, cx, cy, r * 0.55, '#5f7f3a');
    for (const [dx, dy] of [[-0.3, -0.25], [0.3, -0.1], [0, 0.3]]) circle(ctx, cx + dx * r, cy + dy * r, r * 0.25, '#f7f5ee');
  },
  cocoa(ctx, cx, cy, r, s) {
    circle(ctx, cx, cy, r * 0.85, '#2f6b2a');
    circle(ctx, cx - r * 0.25, cy - r * 0.25, r * 0.35, '#3f7f35');
    for (const [dx, dy] of [[0.3, 0.1], [-0.2, 0.35]]) {
      ctx.fillStyle = '#d0782a';
      ctx.beginPath();
      ctx.ellipse(cx + dx * r, cy + dy * r, r * 0.12, r * 0.22, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  coffee(ctx, cx, cy, r, s) {
    circle(ctx, cx, cy, r * 0.7, '#245a2a');
    for (const [dx, dy] of [[-0.3, 0], [0.25, -0.25], [0.15, 0.3]]) circle(ctx, cx + dx * r, cy + dy * r, r * 0.12, '#b3262a');
  },
};

// Plantage: Boden, Pflanzen im Raster und ein Schuppen mit Palmstrohdach oben links
const plantation = (plant, soil = SOIL) => (ctx, color, x, y, w, h, s) => {
  ctx.fillStyle = shade(soil, 0.05);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = shade(soil, -0.35);
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.strokeRect(x, y, w, h);
  const cols = Math.max(2, Math.round(w / (s * 0.75)));
  const rows = Math.max(2, Math.round(h / (s * 0.75)));
  const r = Math.min(w / cols, h / rows) * 0.45;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      if (i < 2 && j < 2 && cols > 2) continue; // Platz für den Schuppen
      PLANTS[plant](ctx, x + (i + 0.5) * (w / cols), y + (j + 0.5) * (h / rows), r, s);
    }
  }
  if (cols > 2) thatchRoof(ctx, x + s * 0.08, y + s * 0.08, (w / cols) * 2 - s * 0.16, (h / rows) * 2 - s * 0.16, s);
};

// Fass von oben
function barrel(ctx, cx, cy, r, s) {
  circle(ctx, cx, cy, r, '#7a5230');
  ctx.strokeStyle = '#2f2015';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
  ctx.stroke();
}

// Sack von oben
function sack(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();
  circle(ctx, cx, cy - r * 0.55, r * 0.25, shade(color, -0.3));
}

// Herrenhaus der Grundbesitzer: weisse Fassade, Dach in der Stufenfarbe, Säulenreihe, Kiesweg, Palme.
function herrenhaus(ctx, color, x, y, w, h, s) {
  ctx.fillStyle = '#d8cfb8';
  ctx.fillRect(x + w * 0.44, y + h * 0.7, w * 0.12, h * 0.26);
  ctx.fillStyle = '#f2eee4';
  ctx.fillRect(x + w * 0.08, y + h * 0.12, w * 0.84, h * 0.56);
  gableRoof(ctx, color, x + w * 0.06, y + h * 0.06, w * 0.88, h * 0.36);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) ctx.fillRect(x + w * (0.14 + i * 0.16), y + h * 0.46, w * 0.05, h * 0.22);
  ctx.strokeStyle = shade('#f2eee4', -0.35);
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.strokeRect(x + w * 0.08, y + h * 0.12, w * 0.84, h * 0.56);
  circle(ctx, x + w * 0.84, y + h * 0.84, s * 0.2, '#3f8f3a');
  circle(ctx, x + w * 0.84, y + h * 0.84, s * 0.06, '#7a5230');
}

export const CARIBBEAN_SHAPES = {
  // Hütte, je Stufe ausgebaut (level = Rang der Stufe in ihrer Kette):
  // 0 kleine Strohhütte mit Feuerstelle; 1 grössere Hütte mit Veranda, Fensterläden in der Stufenfarbe,
  // Gemüsebeet und Zaun; 2 (Kaufleute) Holzhaus mit rotem Blechdach, Seitenflügel und Blumen;
  // ab 3 (Grundbesitzer) weisses Herrenhaus mit Säulen, Kiesweg und Palme.
  hut(ctx, color, x, y, w, h, s, phase = 0, level = 0) {
    yard(ctx, SAND, x, y, w, h, s);
    if (level <= 0) {
      thatchRoof(ctx, x + w * 0.18, y + h * 0.14, w * 0.58, h * 0.5, s);
      ctx.fillStyle = color;
      ctx.fillRect(x + w * 0.4, y + h * 0.64, w * 0.14, h * 0.12);
      circle(ctx, x + w * 0.8, y + h * 0.82, s * 0.14, '#6b4423');
      circle(ctx, x + w * 0.8, y + h * 0.82, s * 0.07, '#e8742a');
      return;
    }
    // Zaun
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.setLineDash([s * 0.12, s * 0.08]);
    ctx.strokeRect(x + s * 0.06, y + s * 0.06, w - s * 0.12, h - s * 0.12);
    ctx.setLineDash([]);
    const roofH = h * 0.5;
    if (level >= 3) {
      herrenhaus(ctx, color, x, y, w, h, s);
      return;
    }
    if (level >= 2) {
      // Kaufleute: Seitenflügel mit eigenem Blechdach und Blumentöpfe an der Veranda
      gableRoof(ctx, '#8f3826', x + w * 0.6, y + h * 0.1, w * 0.3, h * 0.34);
      for (const fx of [0.62, 0.72, 0.82]) circle(ctx, x + w * fx, y + h * 0.84, s * 0.07, '#d9468f');
    }
    if (level >= 2) gableRoof(ctx, '#a8432f', x + w * 0.1, y + h * 0.1, w * (level >= 2 ? 0.56 : 0.8), roofH);
    else thatchRoof(ctx, x + w * 0.1, y + h * 0.1, w * 0.8, roofH, s);
    // Fensterläden in der Stufenfarbe
    ctx.fillStyle = color;
    for (const fx of [0.16, 0.74]) ctx.fillRect(x + w * fx, y + h * 0.1 + roofH * 0.35, w * 0.1, roofH * 0.3);
    // Veranda aus Planken
    ctx.fillStyle = PLANK;
    ctx.fillRect(x + w * 0.1, y + h * 0.6, w * 0.8, h * 0.13);
    ctx.strokeStyle = shade(PLANK, -0.4);
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    for (let i = 1; i < 5; i++) {
      ctx.moveTo(x + w * (0.1 + i * 0.16), y + h * 0.6);
      ctx.lineTo(x + w * (0.1 + i * 0.16), y + h * 0.73);
    }
    ctx.stroke();
    // Gemüsebeet
    ctx.fillStyle = SOIL;
    ctx.fillRect(x + w * 0.14, y + h * 0.78, w * 0.42, h * 0.12);
    for (let i = 0; i < 4; i++) circle(ctx, x + w * (0.2 + i * 0.1), y + h * 0.84, s * 0.06, '#4f8f3a');
  },

  bananaPlantation: plantation('banana'),
  tomatoFarm: plantation('tomato'),
  sugarcaneField: plantation('sugarcane'),
  tobaccoField: plantation('tobacco'),
  cottonField: plantation('cotton'),
  cocoaPlantation: plantation('cocoa', '#6a5230'),
  coffeePlantation: plantation('coffee', '#6a5230'),

  // Zigarrenmanufaktur: Haus und offener Trockenschuppen mit hängenden Tabakblättern
  cigarFactory(ctx, color, x, y, w, h, s) {
    yard(ctx, SAND, x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.45);
    const top = y + h * 0.58;
    ctx.fillStyle = shade(THATCH, -0.1);
    ctx.fillRect(x + w * 0.08, top, w * 0.84, h * 0.34);
    for (let i = 0; i < 4; i++) {
      const lx = x + w * (0.18 + i * 0.2);
      ctx.fillStyle = i % 2 ? '#8a5a2a' : '#a8742f';
      ctx.beginPath();
      ctx.ellipse(lx, top + h * 0.17, w * 0.06, h * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // Perlentaucher: Hütte, Steg, Ruderboot und offene Muschel
  pearlDiver(ctx, color, x, y, w, h, s) {
    yard(ctx, SAND, x, y, w, h, s);
    thatchRoof(ctx, x + s * 0.1, y + s * 0.1, w * 0.48, h * 0.45, s);
    ctx.fillStyle = PLANK;
    ctx.fillRect(x + w * 0.64, y + h * 0.05, w * 0.22, h * 0.9);
    ctx.fillStyle = '#7a4a2a';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.35, y + h * 0.78, w * 0.2, h * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    circle(ctx, x + w * 0.2, y + h * 0.62, s * 0.18, '#e8d9d0');
    circle(ctx, x + w * 0.2, y + h * 0.62, s * 0.07, '#ffffff');
  },

  // Pulvermühle: Steinhaus, Fässer und rote Warnfahne
  powderMill(ctx, color, x, y, w, h, s) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w * 0.6, h * 0.55);
    for (const [fx, fy] of [[0.25, 0.8], [0.45, 0.8], [0.35, 0.66]]) barrel(ctx, x + w * fx, y + h * fy, s * 0.15, s);
    const px = x + w * 0.82;
    line(ctx, '#3d2a17', Math.max(1, s * 0.05), [[px, y + h * 0.9], [px, y + h * 0.15]]);
    ctx.fillStyle = '#c1121f';
    ctx.fillRect(px, y + h * 0.15, s * 0.32, s * 0.2);
    circle(ctx, x + w * 0.75, y + h * 0.78, s * 0.14, '#2b2b2b');
  },

  // Köhlerei: zwei dunkle Meiler mit Rauch, daneben ein Holzstapel
  charcoalKiln(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, '#8f8468', x, y, w, h, s);
    const piles = [[0.33, 0.4, 0.27], [0.68, 0.62, 0.22]];
    for (const [fx, fy, r] of piles) {
      circle(ctx, x + w * fx, y + h * fy, w * r, shade(color, 0.15));
      circle(ctx, x + w * fx, y + h * fy, w * r * 0.7, color);
    }
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? PLANK : shade(PLANK, -0.15);
      ctx.fillRect(x + w * 0.1, y + h * (0.72 + i * 0.07), w * 0.32, h * 0.055);
    }
    if (phase > 0) {
      const [fx, fy] = piles[0];
      for (let i = 0; i < 3; i++) {
        const t = (phase + i / 3) % 1;
        circle(ctx, x + w * fx + t * s * 0.4, y + h * fy - s * t * 0.8, s * (0.1 + t * 0.14), `rgba(110,110,110,${0.55 * (1 - t)})`);
      }
    }
  },

  // Möbelschreinerei: Werkstatt, Bretterstapel und ein fertiger Stuhl im Hof
  furnitureWorkshop(ctx, color, x, y, w, h, s) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.5);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? PLANK : shade(PLANK, -0.15);
      ctx.fillRect(x + w * 0.08, y + h * (0.64 + i * 0.09), w * 0.38, h * 0.07);
    }
    const cx = x + w * 0.72;
    const cy = y + h * 0.76;
    const c = s * 0.32;
    ctx.fillStyle = '#7a2e1e';
    ctx.fillRect(cx - c / 2, cy - c / 2, c, c);
    ctx.fillStyle = shade('#7a2e1e', -0.3);
    ctx.fillRect(cx - c / 2, cy - c / 2, c, c * 0.25);
  },

  // Kaffeerösterei: Haus mit Schornstein, Röstrommel und Kaffeesäcken
  coffeeRoaster(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, '#a89f80', x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.5);
    const cx = x + w * 0.22;
    ctx.fillStyle = '#5a3d30';
    ctx.fillRect(cx - s * 0.12, y + s * 0.05, s * 0.24, s * 0.4);
    if (phase > 0) {
      for (let i = 0; i < 3; i++) {
        const t = (phase + i / 3) % 1;
        circle(ctx, cx + t * s * 0.4, y - s * t * 0.7, s * (0.1 + t * 0.12), `rgba(150,120,90,${0.5 * (1 - t)})`);
      }
    }
    const dx = x + w * 0.3;
    const dy = y + h * 0.77;
    circle(ctx, dx, dy, s * 0.24, '#3a3a3a');
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(phase * Math.PI * 2);
    line(ctx, '#9aa0a6', Math.max(1, s * 0.04), [[-s * 0.18, 0], [s * 0.18, 0]]);
    ctx.restore();
    sack(ctx, x + w * 0.65, y + h * 0.8, s * 0.16, '#c2a878');
    sack(ctx, x + w * 0.83, y + h * 0.8, s * 0.16, '#c2a878');
  },
};
