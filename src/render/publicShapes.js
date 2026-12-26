// Formen für Einrichtungen (Arztpraxis, Schule, Krankenhaus, Universität), Polizeiwache, die Papiermühle, die Salpetersiederei
// und die Einrichtungen fürs Wohlbefinden (Marktplatz, Badehaus, Friedhof, Bordell, Bibliothek, Zirkus, Theater, Park, Gefängnis).
// Gleiche Aufrufweise wie in buildingShapes.js: (ctx, color, x, y, w, h, s, phase).
import { circle, gableRoof, line, shade, yard } from './sprites.js';

const GROUND = '#a89f80';
const CROSS = '#c62828';

// Rotes Kreuz auf weissem Grund
function redCross(ctx, cx, cy, r) {
  circle(ctx, cx, cy, r, '#ffffff');
  ctx.fillStyle = CROSS;
  ctx.fillRect(cx - r * 0.2, cy - r * 0.65, r * 0.4, r * 1.3);
  ctx.fillRect(cx - r * 0.65, cy - r * 0.2, r * 1.3, r * 0.4);
}

// Flachdach von oben mit Rand
function flatRoof(ctx, color, x, y, w, h, s) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = shade(color, -0.35);
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.strokeRect(x, y, w, h);
}

// Aufgeschlagenes Buch
function book(ctx, cx, cy, r, s) {
  ctx.fillStyle = '#f5efe0';
  ctx.fillRect(cx - r, cy - r * 0.55, r * 2, r * 1.1);
  ctx.strokeStyle = '#5a3a1a';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.strokeRect(cx - r, cy - r * 0.55, r * 2, r * 1.1);
  line(ctx, '#5a3a1a', Math.max(1, s * 0.04), [[cx, cy - r * 0.55], [cx, cy + r * 0.55]]);
}

export const PUBLIC_SHAPES = {
  // Arztpraxis: Haus mit Schild (rotes Kreuz) und Bank vor der Tür
  doctor(ctx, color, x, y, w, h, s) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, '#9c6b4e', x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.55);
    redCross(ctx, x + w * 0.3, y + h * 0.8, s * 0.24);
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(x + w * 0.55, y + h * 0.74, w * 0.32, h * 0.1);
  },

  // Schule: langes Haus mit Glockentürmchen, Pausenplatz mit Schiefertafel
  school(ctx, color, x, y, w, h, s) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.5);
    const tx = x + w / 2;
    const ty = y + s * 0.1 + h * 0.25;
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(tx - s * 0.18, ty - s * 0.18, s * 0.36, s * 0.36);
    circle(ctx, tx, ty, s * 0.1, '#e0b52b');
    ctx.fillStyle = '#2f3b33';
    ctx.fillRect(x + w * 0.15, y + h * 0.7, w * 0.36, h * 0.16);
    line(ctx, '#e8e8e8', Math.max(1, s * 0.03), [[x + w * 0.2, y + h * 0.76], [x + w * 0.4, y + h * 0.76]]);
    circle(ctx, x + w * 0.72, y + h * 0.78, s * 0.14, '#c94f4f');
  },

  // Krankenhaus: grosser heller Bau mit Innenhof und rotem Kreuz auf dem Dach
  hospital(ctx, color, x, y, w, h, s) {
    yard(ctx, GROUND, x, y, w, h, s);
    flatRoof(ctx, color, x + w * 0.08, y + h * 0.08, w * 0.84, h * 0.62, s);
    ctx.fillStyle = '#7fa66a';
    ctx.fillRect(x + w * 0.32, y + h * 0.28, w * 0.36, h * 0.24);
    redCross(ctx, x + w * 0.5, y + h * 0.4, s * 0.3);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(120,160,190,0.9)';
      ctx.fillRect(x + w * (0.12 + i * 0.13), y + h * 0.12, w * 0.06, h * 0.06);
    }
    // Zufahrt
    ctx.fillStyle = '#cfc6ad';
    ctx.fillRect(x + w * 0.42, y + h * 0.7, w * 0.16, h * 0.26);
  },

  // Universität: Säulenhalle mit Kuppel, Buch im Hof
  university(ctx, color, x, y, w, h, s) {
    yard(ctx, GROUND, x, y, w, h, s);
    flatRoof(ctx, '#c9b48f', x + w * 0.08, y + h * 0.08, w * 0.84, h * 0.5, s);
    circle(ctx, x + w * 0.5, y + h * 0.33, Math.min(w, h) * 0.2, '#6f8f8a');
    circle(ctx, x + w * 0.45, y + h * 0.28, Math.min(w, h) * 0.07, '#9fbcb6');
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#f2ead8';
      ctx.fillRect(x + w * (0.13 + i * 0.13), y + h * 0.6, w * 0.06, h * 0.12);
    }
    book(ctx, x + w * 0.5, y + h * 0.84, s * 0.3, s);
  },

  // Papiermühle: Haus, Stapel Holz und Trockengestell mit weissen Bögen
  paperMill(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, '#8a6a4a', x + s * 0.1, y + s * 0.1, w * 0.58, h * 0.55);
    const rx = x + w * 0.72;
    line(ctx, '#5a3a1a', Math.max(1, s * 0.04), [[rx, y + h * 0.1], [rx, y + h * 0.6]]);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#f7f4ea';
      const sway = phase > 0 ? Math.sin((phase + i / 3) * Math.PI * 2) * s * 0.04 : 0;
      ctx.fillRect(rx + s * 0.04 + sway, y + h * (0.12 + i * 0.16), w * 0.2, h * 0.11);
    }
    for (let i = 0; i < 3; i++) circle(ctx, x + w * (0.2 + i * 0.14), y + h * 0.82, s * 0.13, '#c49a6c');
  },

  // Salpetersiederei: Schuppen, zwei Erdhaufen, Siedekessel mit weissen Kristallen; Dampf nur, wenn sie läuft
  saltpeterWorks(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, '#8d6e4c', x + s * 0.1, y + s * 0.1, w * 0.55, h * 0.45);
    for (const [fx, fy] of [[0.22, 0.75], [0.42, 0.84]]) {
      circle(ctx, x + w * fx, y + h * fy, s * 0.26, '#6b4f33');
      circle(ctx, x + w * fx - s * 0.06, y + h * fy - s * 0.06, s * 0.14, '#7f6142');
    }
    const kx = x + w * 0.76;
    const ky = y + h * 0.66;
    circle(ctx, kx, ky, s * 0.3, '#3a3a3a');
    circle(ctx, kx, ky, s * 0.22, color);
    for (const [dx, dy] of [[-0.08, -0.05], [0.07, 0.02], [-0.02, 0.09], [0.04, -0.1]]) circle(ctx, kx + dx * s, ky + dy * s, s * 0.04, '#ffffff');
    if (phase > 0) {
      for (let i = 0; i < 3; i++) {
        const t = (phase + i / 3) % 1;
        circle(ctx, kx + t * s * 0.3, ky - s * (0.3 + t * 0.8), s * (0.1 + t * 0.12), `rgba(235,235,235,${0.5 * (1 - t)})`);
      }
    }
  },

  // Küstenkanone: runde Steinbrüstung, Kanonenrohr zur Mitte hin, Kugelstapel
  coastCannon(ctx, color, x, y, w, h, s) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    circle(ctx, cx, cy, Math.min(w, h) * 0.46, '#9a948a');
    circle(ctx, cx, cy, Math.min(w, h) * 0.34, '#c9bd9c');
    line(ctx, '#2b2b2f', Math.max(2, s * 0.16), [[cx - w * 0.12, cy + h * 0.1], [cx + w * 0.34, cy - h * 0.22]]);
    circle(ctx, cx - w * 0.14, cy + h * 0.12, s * 0.1, '#5a4030');
    for (const [dx, dy] of [[-0.2, -0.18], [-0.1, -0.22], [-0.15, -0.1]]) circle(ctx, cx + w * dx, cy + h * dy, s * 0.05, '#2b2b2f');
  },

  // Geschützbatterie: eckige Schanze mit Zinnen, zwei Geschütze, Pulverkammer
  coastBattery(ctx, color, x, y, w, h, s) {
    ctx.fillStyle = '#8a8478';
    ctx.fillRect(x + w * 0.04, y + h * 0.04, w * 0.92, h * 0.92);
    ctx.fillStyle = '#b8ad90';
    ctx.fillRect(x + w * 0.14, y + h * 0.14, w * 0.72, h * 0.72);
    ctx.fillStyle = '#6e695f';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(x + w * (0.08 + i * 0.24), y + h * 0.02, w * 0.12, h * 0.08);
      ctx.fillRect(x + w * (0.08 + i * 0.24), y + h * 0.9, w * 0.12, h * 0.08);
    }
    for (const fy of [0.35, 0.65]) {
      line(ctx, '#2b2b2f', Math.max(2, s * 0.18), [[x + w * 0.3, y + h * fy], [x + w * 0.82, y + h * (fy - 0.08)]]);
      circle(ctx, x + w * 0.3, y + h * fy, s * 0.14, '#4a4038');
    }
    flatRoof(ctx, color, x + w * 0.16, y + h * 0.42, w * 0.14, h * 0.16, s);
  },

  // Polizeiwache: Haus mit dunkelblauem Dach, blaue Laterne mit Stern, Hof mit Gittertor
  policeStation(ctx, color, x, y, w, h, s) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.55);
    const cx = x + w * 0.72;
    const cy = y + h * 0.8;
    circle(ctx, cx, cy, s * 0.22, '#1f6feb');
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 ? 0.07 : 0.16) * s;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.fill();
    ctx.strokeStyle = '#3a3a3a';
    ctx.lineWidth = Math.max(1, s * 0.04);
    for (let i = 0; i < 5; i++) line(ctx, '#3a3a3a', Math.max(1, s * 0.04), [[x + w * (0.1 + i * 0.08), y + h * 0.68], [x + w * (0.1 + i * 0.08), y + h * 0.92]]);
    line(ctx, '#3a3a3a', Math.max(1, s * 0.04), [[x + w * 0.08, y + h * 0.7], [x + w * 0.44, y + h * 0.7]]);
  },
  // Marktplatz: gepflasterter Platz mit Brunnen und bunten Ständen; ausgebaut (Warenhaus) ein grosser Bau mit Glasdach
  marketplace(ctx, color, x, y, w, h, s, phase, level = 0) {
    yard(ctx, '#c9bd9c', x, y, w, h, s);
    if (level > 0) {
      flatRoof(ctx, '#b0703a', x + w * 0.08, y + h * 0.08, w * 0.84, h * 0.7, s);
      ctx.fillStyle = 'rgba(170,210,230,0.9)';
      ctx.fillRect(x + w * 0.3, y + h * 0.2, w * 0.4, h * 0.46);
      for (let i = 1; i < 4; i++) line(ctx, '#5a6a72', Math.max(1, s * 0.03), [[x + w * (0.3 + i * 0.1), y + h * 0.2], [x + w * (0.3 + i * 0.1), y + h * 0.66]]);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = ['#c0392b', '#e0b52b', '#2e86c1', '#27ae60'][i];
        ctx.fillRect(x + w * (0.12 + i * 0.2), y + h * 0.82, w * 0.14, h * 0.08);
      }
      return;
    }
    const stalls = ['#c0392b', '#e0b52b', '#2e86c1', '#27ae60'];
    const spots = [[0.12, 0.12], [0.62, 0.12], [0.12, 0.62], [0.62, 0.62]];
    spots.forEach(([fx, fy], i) => {
      ctx.fillStyle = stalls[i];
      ctx.fillRect(x + w * fx, y + h * fy, w * 0.26, h * 0.2);
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = k % 2 ? '#f5efe0' : stalls[i];
        ctx.fillRect(x + w * (fx + k * 0.087), y + h * fy, w * 0.087, h * 0.07);
      }
      circle(ctx, x + w * (fx + 0.13), y + h * (fy + 0.15), s * 0.08, '#8a5a2a');
    });
    circle(ctx, x + w * 0.5, y + h * 0.5, s * 0.32, '#8a8a8a');
    circle(ctx, x + w * 0.5, y + h * 0.5, s * 0.22, '#5aa9d6');
  },

  // Badehaus: Haus mit Becken (Wasser) und Schornstein; Dampf über dem Becken nur, wenn es arbeitet
  bathhouse(ctx, color, x, y, w, h, s, phase) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, '#8a5a3a', x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.45);
    ctx.fillStyle = '#4a4a4a';
    ctx.fillRect(x + w * 0.75, y + h * 0.08, w * 0.08, h * 0.16);
    const bx = x + w * 0.15;
    const by = y + h * 0.6;
    ctx.fillStyle = '#d8d0bc';
    ctx.fillRect(bx, by, w * 0.7, h * 0.32);
    ctx.fillStyle = color;
    ctx.fillRect(bx + s * 0.06, by + s * 0.06, w * 0.7 - s * 0.12, h * 0.32 - s * 0.12);
    if (phase > 0) {
      for (let i = 0; i < 3; i++) {
        const t = (phase + i / 3) % 1;
        circle(ctx, bx + w * (0.15 + i * 0.2), by - t * s * 0.4, s * (0.08 + t * 0.08), `rgba(240,240,240,${0.5 * (1 - t)})`);
      }
    }
  },

  // Friedhof: Wiese mit Mauer, Grabsteinen in Reihen und einer kleinen Kapelle
  cemetery(ctx, color, x, y, w, h, s) {
    ctx.fillStyle = '#7f9a5e';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#9a9080';
    ctx.lineWidth = Math.max(1, s * 0.08);
    ctx.strokeRect(x, y, w, h);
    gableRoof(ctx, '#a89a86', x + w * 0.06, y + h * 0.1, w * 0.26, h * 0.5);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const gx = x + w * (0.42 + c * 0.14);
        const gy = y + h * (0.16 + r * 0.28);
        ctx.fillStyle = '#c8c4bc';
        ctx.fillRect(gx, gy, w * 0.06, h * 0.12);
        ctx.fillStyle = '#5e7a44';
        ctx.fillRect(gx - w * 0.01, gy + h * 0.13, w * 0.08, h * 0.05);
      }
    }
    circle(ctx, x + w * 0.18, y + h * 0.8, s * 0.2, '#3f6b35');
  },
  // Bordell: Haus mit rotem Dach und roter Laterne vor der Tür
  brothel(ctx, color, x, y, w, h, s) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, color, x + s * 0.1, y + s * 0.1, w - s * 0.2, h * 0.58);
    line(ctx, '#3a2a1a', Math.max(1, s * 0.04), [[x + w * 0.72, y + h * 0.95], [x + w * 0.72, y + h * 0.72]]);
    circle(ctx, x + w * 0.72, y + h * 0.72, s * 0.14, '#ff3b3b');
    circle(ctx, x + w * 0.72, y + h * 0.72, s * 0.07, '#ffd0d0');
  },

  // Bibliothek: Flachdach mit Oberlicht, aufgeschlagenes Buch im Hof
  library(ctx, color, x, y, w, h, s) {
    yard(ctx, GROUND, x, y, w, h, s);
    flatRoof(ctx, color, x + w * 0.08, y + h * 0.08, w * 0.84, h * 0.55, s);
    ctx.fillStyle = 'rgba(170,210,230,0.9)';
    ctx.fillRect(x + w * 0.3, y + h * 0.22, w * 0.4, h * 0.2);
    book(ctx, x + w * 0.5, y + h * 0.82, s * 0.28, s);
  },

  // Zirkus: rundes Zelt mit Streifen und Fahne
  circus(ctx, color, x, y, w, h, s) {
    yard(ctx, '#b8a77a', x, y, w, h, s);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.42;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#f5efe0' : color;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
      ctx.fill();
    }
    circle(ctx, cx, cy, s * 0.12, '#e0b52b');
    line(ctx, '#3a3a3a', Math.max(1, s * 0.03), [[cx, cy], [cx, cy - r * 1.05]]);
    ctx.fillStyle = '#2e86c1';
    ctx.fillRect(cx, cy - r * 1.05, s * 0.22, s * 0.14);
  },

  // Theater: Säulenfront, rotes Dach, Masken im Vorplatz
  theater(ctx, color, x, y, w, h, s) {
    yard(ctx, GROUND, x, y, w, h, s);
    gableRoof(ctx, color, x + w * 0.08, y + h * 0.08, w * 0.84, h * 0.5);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#f2ead8';
      ctx.fillRect(x + w * (0.14 + i * 0.16), y + h * 0.6, w * 0.06, h * 0.14);
    }
    circle(ctx, x + w * 0.4, y + h * 0.86, s * 0.14, '#f5efe0');
    circle(ctx, x + w * 0.6, y + h * 0.86, s * 0.14, '#e0b52b');
  },

  // Park: Wiese mit Bäumen, Weg und Teich
  park(ctx, color, x, y, w, h, s) {
    ctx.fillStyle = '#7fb069';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#d9c9a3';
    ctx.lineWidth = Math.max(1, s * 0.12);
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.7);
    ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.3, x + w, y + h * 0.6);
    ctx.stroke();
    circle(ctx, x + w * 0.7, y + h * 0.28, s * 0.35, '#5aa9d6');
    for (const [fx, fy] of [[0.18, 0.2], [0.35, 0.15], [0.2, 0.45], [0.8, 0.85], [0.5, 0.85]]) {
      circle(ctx, x + w * fx, y + h * fy, s * 0.24, color);
      circle(ctx, x + w * fx - s * 0.06, y + h * fy - s * 0.06, s * 0.1, '#6fa05a');
    }
  },

  // Gefängnis: graue Mauer mit Wachturm, Innenhof, Zellenbau
  prison(ctx, color, x, y, w, h, s) {
    ctx.fillStyle = '#8a8a8f';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#b5b2a8';
    ctx.fillRect(x + s * 0.18, y + s * 0.18, w - s * 0.36, h - s * 0.36);
    flatRoof(ctx, color, x + w * 0.3, y + h * 0.25, w * 0.6, h * 0.45, s);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(x + w * (0.35 + i * 0.11), y + h * 0.42, w * 0.04, h * 0.1);
    }
    ctx.fillStyle = '#4a4a50';
    ctx.fillRect(x, y, s * 0.4, s * 0.4);
  },
};
