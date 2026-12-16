// Formen für Gelände, Vorkommen, Gebäude und Schiffe, nur mit Canvas-Befehlen (keine Bilddateien).
// Alle Funktionen zeichnen in Bildschirmkoordinaten: (x, y) ist die linke obere Ecke, s die Kachelgrösse in Pixeln.

// Fester Zufallswert 0..1 je Kachel (gleiche Kachel, gleicher Wert), damit nichts flackert.
export function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const shadeCache = new Map();
// Farbe aufhellen (f > 0) oder abdunkeln (f < 0), f zwischen -1 und 1.
export function shade(hex, f) {
  const key = hex + f;
  if (shadeCache.has(key)) return shadeCache.get(key);
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(f >= 0 ? c + (255 - c) * f : c * (1 + f));
  const result = `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
  shadeCache.set(key, result);
  return result;
}

// Vier leicht verschiedene Töne je Geländefarbe, damit Flächen nicht eintönig wirken.
export const tones = (hex) => [-0.06, -0.02, 0.02, 0.05].map((f) => shade(hex, f));

export function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export const line = (ctx, color, width, points) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
};

// Boden des Grundstücks (heller Platz) mit Rand
export function yard(ctx, color, x, y, w, h, s) {
  ctx.fillStyle = shade(color, 0.55);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = shade(color, -0.3);
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.strokeRect(x, y, w, h);
}

// Geländeform: Gipfel im Gebirge, Buckel am Hang, Wellen auf dem See.
export function drawTerrainDetail(ctx, terrain, x, y, s, tx, ty) {
  const r = hash(tx, ty, 1);
  if (terrain === 'mountain' && r < 0.55) {
    const cx = x + s * (0.3 + r * 0.4);
    ctx.fillStyle = 'rgba(60,55,50,0.35)';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.32, y + s * 0.8);
    ctx.lineTo(cx, y + s * 0.2);
    ctx.lineTo(cx + s * 0.32, y + s * 0.8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.1, y + s * 0.38);
    ctx.lineTo(cx, y + s * 0.2);
    ctx.lineTo(cx + s * 0.1, y + s * 0.38);
    ctx.fill();
  } else if (terrain === 'hill' && r < 0.35) {
    ctx.strokeStyle = 'rgba(40,50,20,0.3)';
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.75, s * 0.3, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if ((terrain === 'lake' || terrain === 'sea') && r < 0.12) {
    drawWave(ctx, x, y, s, r);
  }
}

export function drawWave(ctx, x, y, s, r) {
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(1, s * 0.06);
  const cx = x + s * (0.2 + r * 4);
  const cy = y + s * 0.5;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.18, Math.PI * 1.1, Math.PI * 1.9);
  ctx.arc(cx + s * 0.34, cy, s * 0.18, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
}

// Vorkommen: Bäume, Ackerfurchen, Fische, Lehm oder Gestein (Art aus data/resources.json, Feld `look`).
export function drawResource(ctx, look, color, x, y, s, tx, ty) {
  const r = hash(tx, ty, 2);
  if (look === 'trees') {
    const count = 1 + Math.floor(r * 3);
    const spots = [[0.3, 0.35], [0.68, 0.45], [0.42, 0.72]];
    for (let i = 0; i < count; i++) {
      const [ox, oy] = spots[(i + Math.floor(r * 7)) % 3];
      const size = s * (0.2 + hash(tx, ty, 3 + i) * 0.08);
      circle(ctx, x + s * ox + size * 0.25, y + s * oy + size * 0.3, size, 'rgba(0,0,0,0.25)');
      circle(ctx, x + s * ox, y + s * oy, size, color);
      circle(ctx, x + s * ox - size * 0.3, y + s * oy - size * 0.3, size * 0.45, shade(color, 0.25));
    }
  } else if (look === 'furrows') {
    ctx.fillStyle = color;
    for (let i = 0; i < 3; i++) ctx.fillRect(x + s * 0.08, y + s * (0.15 + i * 0.3), s * 0.84, s * 0.14);
  } else if (look === 'fish') {
    const cx = x + s * (0.3 + r * 0.4);
    const cy = y + s * (0.35 + hash(tx, ty, 4) * 0.3);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 0.2, s * 0.09, 0, 0, Math.PI * 2);
    ctx.moveTo(cx + s * 0.16, cy);
    ctx.lineTo(cx + s * 0.32, cy - s * 0.1);
    ctx.lineTo(cx + s * 0.32, cy + s * 0.1);
    ctx.fill();
  } else if (look === 'pasture') {
    // Weide: Grasbüschel und ein paar Blumen
    ctx.strokeStyle = shade(color, -0.25);
    ctx.lineWidth = Math.max(1, s * 0.05);
    for (const [ox, oy] of [[0.25, 0.35], [0.65, 0.3], [0.45, 0.7], [0.8, 0.75]]) {
      const bx = x + s * ox;
      const by = y + s * oy;
      ctx.beginPath();
      ctx.moveTo(bx - s * 0.06, by - s * 0.1);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + s * 0.06, by - s * 0.1);
      ctx.stroke();
    }
    if (r < 0.5) circle(ctx, x + s * (0.2 + r), y + s * 0.55, s * 0.05, r < 0.25 ? '#ffffff' : '#ffd166');
  } else if (look === 'patch') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x + s * 0.5, y + s * 0.5, s * 0.38, s * 0.28, r * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    circle(ctx, x + s * 0.4, y + s * 0.45, s * 0.06, shade(color, -0.3));
    circle(ctx, x + s * 0.62, y + s * 0.58, s * 0.05, shade(color, -0.3));
  } else {
    // Gestein: zwei, drei Brocken mit dunklem Rand
    const spots = [[0.32, 0.4, 0.17], [0.65, 0.58, 0.14], [0.4, 0.72, 0.11]];
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = Math.max(1, s * 0.04);
    for (const [ox, oy, size] of spots.slice(0, 2 + (r > 0.5 ? 1 : 0))) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + s * ox, y + s * oy, s * size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

// Weg als Band mit Ästen zu den Nachbarn (Weg oder Gebäude). links: { left, right, up, down }
export function drawRoad(ctx, color, x, y, s, links) {
  const w = s * 0.56;
  const m = (s - w) / 2;
  ctx.fillStyle = color;
  ctx.fillRect(x + m, y + m, w, w);
  if (links.left) ctx.fillRect(x, y + m, m, w);
  if (links.right) ctx.fillRect(x + s - m, y + m, m, w);
  if (links.up) ctx.fillRect(x + m, y, w, m);
  if (links.down) ctx.fillRect(x + m, y + s - m, w, m);
}

// Gebäude: Schatten, Grundkörper und eine Form je Art (Dach, Feld, Schornstein, Steg).
// kind: 'house' | 'field' | 'industry' | 'harbor' | 'plain'; w, h in Pixeln.
export function drawBuilding(ctx, kind, color, x, y, w, h, s, smoke = 0) {
  const inset = s * 0.06;
  const bx = x + inset;
  const by = y + inset;
  const bw = w - 2 * inset;
  const bh = h - 2 * inset;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(bx + s * 0.12, by + s * 0.12, bw, bh);

  if (kind === 'field') {
    // Acker mit Reihen, kleine Scheune oben links
    ctx.fillStyle = shade(color, -0.15);
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = shade(color, 0.12);
    const rows = Math.max(3, Math.round(bh / (s * 0.45)));
    for (let i = 0; i < rows; i++) ctx.fillRect(bx + bw * 0.05, by + (bh / rows) * (i + 0.25), bw * 0.9, (bh / rows) * 0.45);
    gableRoof(ctx, '#8b5a2b', bx, by, s * 0.95, s * 0.95);
    return;
  }
  if (kind === 'house') {
    gableRoof(ctx, color, bx, by, bw, bh);
    ctx.fillStyle = shade(color, -0.45);
    ctx.fillRect(bx + bw * 0.68, by + bh * 0.12, bw * 0.12, bh * 0.2);
    return;
  }
  // Betriebe: Mauer mit hellerer Dachkante
  ctx.fillStyle = color;
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = shade(color, 0.22);
  ctx.fillRect(bx, by, bw, bh * 0.18);
  ctx.strokeStyle = shade(color, -0.4);
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.strokeRect(bx, by, bw, bh);
  if (kind === 'industry') {
    const cw = s * 0.28;
    const cx = bx + cw * 0.6; // links, damit der Zustandsmarker oben rechts frei bleibt
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(cx, by - s * 0.15, cw, s * 0.6);
    if (smoke > 0) {
      for (let i = 0; i < 3; i++) {
        const t = (smoke + i / 3) % 1;
        circle(ctx, cx + cw / 2 + t * s * 0.5, by - s * (0.25 + t * 0.9), s * (0.12 + t * 0.15), `rgba(200,200,200,${0.5 * (1 - t)})`);
      }
    }
  } else if (kind === 'harbor') {
    ctx.strokeStyle = shade(color, 0.3);
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      ctx.moveTo(bx + (bw * i) / 4, by + bh * 0.25);
      ctx.lineTo(bx + (bw * i) / 4, by + bh * 0.95);
    }
    ctx.stroke();
  }
}

// Satteldach von oben: zwei Dachflächen und ein heller First.
export function gableRoof(ctx, color, x, y, w, h) {
  ctx.fillStyle = shade(color, -0.12);
  ctx.fillRect(x, y, w, h / 2);
  ctx.fillStyle = shade(color, 0.12);
  ctx.fillRect(x, y + h / 2, w, h / 2);
  ctx.fillStyle = shade(color, 0.35);
  ctx.fillRect(x, y + h / 2 - Math.max(1, h * 0.04), w, Math.max(1, h * 0.08));
  ctx.strokeStyle = shade(color, -0.45);
  ctx.lineWidth = Math.max(1, w * 0.03);
  ctx.strokeRect(x, y, w, h);
}

// Schiff von oben: spitzer Rumpf in Fahrtrichtung, Segel quer, Kielwasser beim Fahren.
export function drawShip(ctx, color, x, y, length, angle, moving, selected) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const l = length;
  const b = l * 0.38;
  if (moving) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(1, l * 0.08);
    ctx.beginPath();
    ctx.moveTo(-l * 0.5, -b * 0.4);
    ctx.lineTo(-l * 1.3, -b * 0.9);
    ctx.moveTo(-l * 0.5, b * 0.4);
    ctx.lineTo(-l * 1.3, b * 0.9);
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4423';
  ctx.strokeStyle = selected ? '#ffffff' : '#2b1a0c';
  ctx.lineWidth = selected ? 3 : 1;
  ctx.beginPath();
  ctx.moveTo(l * 0.6, 0);
  ctx.quadraticCurveTo(l * 0.2, -b, -l * 0.5, -b * 0.7);
  ctx.lineTo(-l * 0.5, b * 0.7);
  ctx.quadraticCurveTo(l * 0.2, b, l * 0.6, 0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(-l * 0.08, -b * 1.05, l * 0.22, b * 2.1);
  ctx.restore();
}

// Baustelle: Bretterboden mit Gerüst; Balken unten zeigt Material (braun) bzw. Bauzeit (grün).
export function drawSite(ctx, x, y, w, h, s, material, progress) {
  ctx.fillStyle = 'rgba(196, 160, 110, 0.85)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.strokeRect(x + s * 0.1, y + s * 0.1, w - s * 0.2, h - s * 0.2);
  ctx.beginPath();
  ctx.moveTo(x + s * 0.1, y + s * 0.1);
  ctx.lineTo(x + w - s * 0.1, y + h - s * 0.1);
  ctx.moveTo(x + w - s * 0.1, y + s * 0.1);
  ctx.lineTo(x + s * 0.1, y + h - s * 0.1);
  ctx.stroke();
  const bar = Math.max(2, s * 0.15);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x, y + h - bar, w, bar);
  ctx.fillStyle = progress > 0 ? '#57cc99' : '#c08040';
  ctx.fillRect(x, y + h - bar, w * (progress > 0 ? progress : material), bar);
}

// Karren von oben: Kasten mit Rädern; helle Ladung, wenn er etwas fährt.
export function drawCart(ctx, cx, cy, s, loaded) {
  const w = Math.max(4, s * 0.45);
  const h = Math.max(3, s * 0.3);
  ctx.fillStyle = '#3d2a17';
  ctx.fillRect(cx - w / 2 - 1, cy - h / 2 - 1, w + 2, h + 2);
  ctx.fillStyle = '#9a6a3a';
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  if (loaded) {
    ctx.fillStyle = '#f2d17a';
    ctx.fillRect(cx - w / 4, cy - h / 4, w / 2, h / 2);
  }
}
