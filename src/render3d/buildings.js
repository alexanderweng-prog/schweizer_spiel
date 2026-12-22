// Im Code gebaute Gebäude (Platzhalter, bis ein Modell in data/models.json unter `files` eingetragen ist).
// Ein Rezept baut die Form für eine Grundfläche w × d; Farbe und Zutaten kommen aus den Daten.
import * as THREE from 'three';
import { hash } from '../render/sprites.js';
import { Shape } from './shape.js';

const WOOD = '#8a6440';
const DARK = '#5a3f28';
const PLASTER = '#efe6d2';
const STONE = '#b9b2a4';
const BRICK = '#a5563f';
const GLASS = '#3d4b57';
const YARD = '#cdbb93';

const mix = (a, b, f) => `#${new THREE.Color(a).lerp(new THREE.Color(b), f).getHexString()}`;

// Fensterreihe an Vorder- und Rückseite
function windows(s, x, y, z, w, d, count, size = 0.12) {
  for (let i = 0; i < count; i++) {
    const wx = x + (w * (i + 0.5)) / count - w / 2;
    for (const side of [1, -1]) s.box(wx, y, z + (side * d) / 2, size, size * 1.35, 0.03, GLASS);
  }
  return s;
}

const PROPS = {
  barrels: (s, x, z) => s.cyl(x, 0, z, 0.09, 0.09, 0.2, 7, '#94683c').cyl(x + 0.21, 0, z + 0.03, 0.09, 0.09, 0.2, 7, '#7d5530').cyl(x + 0.1, 0.2, z, 0.09, 0.09, 0.2, 7, '#a87a48'),
  crates: (s, x, z) => s.box(x, 0, z, 0.2, 0.18, 0.2, '#b58a55', 0.2).box(x + 0.24, 0, z, 0.17, 0.15, 0.17, '#9c7343', -0.3).box(x + 0.03, 0.18, z, 0.15, 0.13, 0.15, '#c69c66', 0.5),
  logs: (s, x, z) => { for (const [dx, y] of [[0, 0.07], [0.15, 0.07], [0.3, 0.07], [0.07, 0.2], [0.22, 0.2]]) s.cyl(x + dx - 0.08, y, z - 0.22, 0.07, 0.07, 0.45, 6, dx % 0.3 ? '#8b6038' : '#a2744a', Math.PI / 2); return s; },
  planks: (s, x, z) => s.box(x, 0, z, 0.5, 0.05, 0.22, '#d9b47c').box(x, 0.06, z, 0.46, 0.05, 0.2, '#c9a267').box(x, 0.12, z, 0.5, 0.05, 0.18, '#e2c08b'),
  stump: (s, x, z) => s.cyl(x, 0, z, 0.1, 0.12, 0.13, 7, '#9a7146').box(x + 0.05, 0.12, z, 0.03, 0.22, 0.03, '#6b4a2c', 0, 0, -0.5),
  sacks: (s, x, z) => s.ball(x, 0.08, z, 0.12, '#e3d3ad').ball(x + 0.2, 0.08, z + 0.04, 0.12, '#d4c298').ball(x + 0.1, 0.22, z, 0.11, '#eadcb9'),
  coal: (s, x, z) => s.cone(x, 0, z, 0.22, 0.2, 7, '#2e2c2c').cone(x + 0.2, 0, z + 0.05, 0.14, 0.13, 6, '#3b3838'),
  bricks: (s, x, z) => s.box(x, 0, z, 0.32, 0.2, 0.2, '#b5573f').box(x, 0.2, z, 0.2, 0.08, 0.16, '#c5674d'),
  kiln: (s, x, z) => s.cyl(x, 0, z, 0.17, 0.26, 0.4, 8, '#8f4a36').box(x, 0, z + 0.22, 0.14, 0.16, 0.08, '#2c211c'),
  racks: (s, x, z) => { for (const dx of [-0.2, 0.2]) s.box(x + dx, 0, z, 0.04, 0.38, 0.04, WOOD); s.box(x, 0.34, z, 0.5, 0.03, 0.03, WOOD); for (const dx of [-0.13, 0, 0.13]) s.box(x + dx, 0.18, z, 0.05, 0.16, 0.02, '#cfe0e6'); return s; },
  tables: (s, x, z) => s.box(x, 0.13, z, 0.36, 0.04, 0.2, '#b58a55').box(x, 0, z, 0.05, 0.13, 0.05, DARK).box(x, 0.06, z + 0.17, 0.34, 0.03, 0.07, WOOD).box(x, 0.06, z - 0.17, 0.34, 0.03, 0.07, WOOD),
};

const yard = (s, w, d, hex = YARD) => s.box(0, -0.9, 0, w - 0.1, 0.93, d - 0.1, hex); // Sockel reicht ins Gelände hinein

function fence(s, w, d) {
  const [a, b] = [w / 2 - 0.1, d / 2 - 0.1];
  for (const side of [1, -1]) {
    s.box(0, 0.14, side * b, 2 * a, 0.03, 0.03, WOOD).box(side * a, 0.14, 0, 0.03, 0.03, 2 * b, WOOD);
    for (let x = -a; x <= a + 0.01; x += (2 * a) / Math.round(2 * a / 0.5)) s.box(x, 0, side * b, 0.04, 0.2, 0.04, DARK);
    for (let z = -b; z <= b + 0.01; z += (2 * b) / Math.round(2 * b / 0.5)) s.box(side * a, 0, z, 0.04, 0.2, 0.04, DARK);
  }
  return s;
}

// Fachwerk: Balken vor heller Wand
function timberFrame(s, x, y, z, w, h, d) {
  for (const side of [1, -1]) {
    const fz = z + side * (d / 2 + 0.005);
    for (let i = 0; i <= 4; i++) s.box(x - w / 2 + (w * i) / 4, y, fz, 0.045, h, 0.03, DARK);
    s.box(x, y, fz, w, 0.045, 0.035, DARK).box(x, y + h - 0.045, fz, w, 0.045, 0.035, DARK).box(x, y + h * 0.48, fz, w, 0.035, 0.03, DARK);
    const fx = x + side * (w / 2 + 0.005);
    for (let i = 0; i <= 2; i++) s.box(fx, y, z - d / 2 + (d * i) / 2, 0.03, h, 0.045, DARK);
    s.box(fx, y + h - 0.045, z, 0.035, 0.045, d, DARK).box(fx, y + h * 0.48, z, 0.03, 0.035, d, DARK);
  }
  return s;
}

const RECIPES = {
  // Wohnhaus: Rang der Stufe (0 Bauern … 4 Ingenieure) bestimmt Grösse und Bauart, das Zeitalter die Wände.
  house(s, w, d, { rank, era, color, variant }) {
    const v = (n) => hash(variant, rank, n);
    const mirror = variant % 2 ? 1 : -1;
    yard(s, w, d, rank < 2 ? '#a9bb74' : '#c9bda2');
    const roof = mix(rank === 0 && era === 0 ? '#c9a45c' : '#a8513a', color, 0.5);
    if (rank === 0) {
      const wall = era === 0 ? '#9c744a' : PLASTER;
      const x = mirror * -0.2;
      s.box(x, 0, -0.2, 1.15, 0.42, 0.85, wall).gable(x, 0.42, -0.2, 1.15, 0.55, 0.85, roof, wall, variant % 3 === 0, 0.12);
      s.box(x, 0, 0.23, 0.2, 0.32, 0.04, DARK).box(x + 0.35, 0.16, 0.23, 0.14, 0.14, 0.03, GLASS).box(x - 0.35, 0.16, 0.23, 0.14, 0.14, 0.03, GLASS);
      s.chimney(x + 0.35, 0.55, -0.3, 0.5, 0.13, STONE);
      for (let i = 0; i < 3; i++) s.box(mirror * 0.62, 0.03, -0.45 + i * 0.24, 0.42, 0.05, 0.12, '#6d5233').ball(mirror * 0.52, 0.11, -0.45 + i * 0.24, 0.06, '#5d9142').ball(mirror * 0.7, 0.11, -0.45 + i * 0.24, 0.06, '#74a84e');
      PROPS[v(1) < 0.5 ? 'logs' : 'stump'](s, mirror * 0.5, 0.6);
      return s;
    }
    const floors = [0, 1, 2, 2, 3][rank];
    const wall = era === 2 ? mix(BRICK, color, 0.15) : rank === 4 ? '#e4dccb' : mix(PLASTER, color, 0.08 + v(2) * 0.1);
    const fw = [0, 1.3, 1.4, 1.6, 1.62][rank];
    const fd = [0, 1.0, 1.15, 1.25, 1.4][rank];
    const fh = 0.5;
    const z = -0.12;
    s.box(0, 0, z, fw + 0.06, 0.12, fd + 0.06, STONE);
    for (let f = 0; f < floors; f++) {
      const y = 0.12 + f * fh;
      s.box(0, y, z, fw, fh, fd, wall);
      if (era < 2 && rank < 4) timberFrame(s, 0, y, z, fw, fh, fd);
      else s.box(0, y + fh - 0.05, z, fw + 0.05, 0.05, fd + 0.05, STONE);
      windows(s, 0, y + 0.17, z, fw * 0.95, fd + 0.04, rank < 3 ? 3 : 4);
    }
    const top = 0.12 + floors * fh;
    s.gable(0, top, z, fw, rank === 4 ? 0.45 : 0.62, fd, roof, wall, rank < 3 && variant % 3 === 0);
    s.box(0, 0.05, z + fd / 2 + 0.02, 0.22, 0.4, 0.05, rank > 2 ? '#2f4a3f' : DARK);
    s.chimney(mirror * fw * 0.3, top + 0.2, z - 0.15, 0.55, 0.15, era === 2 ? BRICK : STONE);
    if (rank >= 3) for (const x of [-0.35, 0.35]) s.box(x, top + 0.08, z + fd * 0.32, 0.24, 0.24, 0.3, wall).box(x, top + 0.13, z + fd * 0.32 + 0.16, 0.12, 0.13, 0.02, GLASS).box(x, top + 0.32, z + fd * 0.32, 0.32, 0.05, 0.36, roof);
    if (rank === 1) PROPS[v(3) < 0.5 ? 'barrels' : 'crates'](s, mirror * 0.68, 0.68);
    else for (const x of [-0.72, 0.72]) s.cone(x, 0, 0.72, 0.13, 0.34, 7, '#4f8045');
    return s;
  },

  // Werkstatt: Haupthaus hinten, Hof mit Zutaten vorn
  workshop(s, w, d, { color, wood, chimney, props = [], era }) {
    yard(s, w, d);
    const wall = wood ? WOOD : era === 2 ? BRICK : PLASTER;
    const bw = w - 0.35;
    const bd = Math.min(1.15, d * 0.58);
    const z = -d / 2 + 0.18 + bd / 2;
    s.box(0, 0, z, bw, 0.62, bd, wall);
    if (!wood && era < 2) timberFrame(s, 0, 0, z, bw, 0.62, bd);
    s.gable(0, 0.62, z, bw, 0.55, bd, mix('#8f4f38', color, 0.6), wall);
    s.box(-bw * 0.2, 0, z + bd / 2, 0.34, 0.42, 0.05, DARK);
    windows(s, bw * 0.22, 0.24, z, bw * 0.45, bd + 0.04, 2);
    if (chimney) s.chimney(bw * 0.3, 0.6, z - 0.1, 0.85, 0.2, BRICK);
    if (d > 2.5) s.box(w / 2 - 0.55, 0, z + bd / 2 + 0.3, 0.7, 0.45, 0.6, wall).gable(w / 2 - 0.55, 0.45, z + bd / 2 + 0.3, 0.7, 0.25, 0.6, mix('#8f4f38', color, 0.6), wall, true);
    props.forEach((p, i) => PROPS[p](s, -w / 2 + 0.4 + (i * (w - 0.7)) / Math.max(1, props.length), d / 2 - 0.38));
    return s;
  },

  // Fabrik: Backsteinhalle mit Sheddach und hohen Kaminen
  factory(s, w, d, { color, chimneys = 1 }) {
    yard(s, w, d, '#aaa294');
    const bw = w - 0.3;
    const bd = d - 0.75;
    const z = -0.22;
    s.box(0, 0, z, bw, 0.85, bd, BRICK).box(0, 0.8, z, bw + 0.05, 0.07, bd + 0.05, STONE);
    windows(s, 0, 0.32, z, bw * 0.95, bd + 0.04, Math.round(bw / 0.42), 0.19);
    const teeth = Math.round(bw / 0.6);
    const tw = bw / teeth;
    for (let i = 0; i < teeth; i++) {
      const x = -bw / 2 + tw * (i + 0.5);
      const [a, b, h] = [tw / 2, bd / 2, 0.34];
      const prism = new THREE.BufferGeometry();
      // Keil: links steil (Glas), rechts flach (Dach)
      prism.setAttribute('position', new THREE.Float32BufferAttribute([-a, 0, b, a, 0, b, -a, h, b, a, 0, -b, -a, 0, -b, -a, h, -b, -a, h, b, a, 0, b, a, 0, -b, -a, h, b, a, 0, -b, -a, h, -b], 3));
      s.add(prism, mix('#6d7075', color, 0.45), x, 0.86, z);
      const glass = new THREE.BufferGeometry();
      glass.setAttribute('position', new THREE.Float32BufferAttribute([-a, 0, -b, -a, 0, b, -a, h, b, -a, 0, -b, -a, h, b, -a, h, -b], 3));
      s.add(glass, '#a9cbd6', x, 0.86, z);
    }
    for (let i = 0; i < chimneys; i++) {
      const x = bw / 2 - 0.25 - i * 0.5;
      const cz = z - bd / 2 + 0.22;
      s.cyl(x, 0.8, cz, 0.1, 0.15, 1.5, 8, '#8f4a38').cyl(x, 2.24, cz, 0.13, 0.12, 0.1, 8, '#4a4340');
      s.smoke.push([x, 2.35, cz]);
    }
    s.box(-bw * 0.25, 0, z + bd / 2, 0.42, 0.5, 0.05, DARK);
    PROPS.crates(s, bw * 0.2, d / 2 - 0.28);
    return PROPS.coal(s, -bw * 0.05, d / 2 - 0.28);
  },

  // Feld: Reihen mit Pflanzen oder eingezäunte Weide mit Tieren, dazu eine Scheune
  field(s, w, d, { crop, animals, low, poles }) {
    yard(s, w, d, animals ? '#8fbf5a' : '#8d6b43');
    const barn = (x, z) => s.box(x, 0, z, 0.85, 0.45, 0.7, '#a34f3a').gable(x, 0.45, z, 0.85, 0.38, 0.7, '#6f5140', '#a34f3a').box(x, 0, z + 0.35, 0.28, 0.34, 0.04, '#f0e6d2');
    barn(-w / 2 + 0.62, -d / 2 + 0.52);
    if (animals) {
      fence(s, w, d);
      for (let i = 0; i < 7; i++) {
        const x = -w / 2 + 0.45 + hash(i, 1, 7) * (w - 0.9);
        const z = -d / 2 + 1.15 + hash(i, 2, 7) * (d - 1.6);
        s.box(x, 0.07, z, 0.24, 0.15, 0.14, animals).box(x + 0.15, 0.14, z, 0.1, 0.1, 0.1, mix(animals, '#3a2c24', 0.25)).box(x - 0.08, 0, z, 0.03, 0.08, 0.1, DARK).box(x + 0.08, 0, z, 0.03, 0.08, 0.1, DARK);
      }
      return s;
    }
    const rows = Math.round(d / 0.36);
    for (let r = 0; r < rows; r++) {
      const z = -d / 2 + (d * (r + 0.5)) / rows;
      const from = z < -d / 2 + 1 ? -w / 2 + 1.2 : -w / 2 + 0.15;
      const length = w / 2 - 0.15 - from;
      s.box(from + length / 2, 0.02, z, length, 0.06, 0.2, '#775735');
      const n = Math.round(length / 0.26);
      for (let i = 0; i < n; i++) {
        const x = from + (length * (i + 0.5)) / n;
        const r2 = hash(i, r, 9);
        const tone = mix(crop, r2 < 0.5 ? '#ffffff' : '#3f3a1a', r2 * 0.16);
        if (poles) s.box(x, 0, z, 0.03, 0.7, 0.03, WOOD).cone(x, 0.08, z, 0.09, 0.6, 5, tone);
        else if (low) s.ball(x, 0.12, z, 0.09, i % 3 ? mix('#5f8f3e', crop, 0.35) : crop);
        else s.box(x, 0.05, z, 0.2, 0.24 + r2 * 0.09, 0.13, tone);
      }
    }
    return s;
  },

  // Öffentliches Gebäude: heller Steinbau mit Walmdach, wahlweise Turm und Säulen
  hall(s, w, d, { color, tower, columns, era }) {
    yard(s, w, d, '#cfc6b2');
    const [bw, bd, bh] = [w - 0.45, d - 0.75, w > 2.5 ? 1.05 : 0.8];
    const z = -0.18;
    const wall = mix(era === 2 ? '#d8c3a6' : PLASTER, color, 0.12);
    const roof = mix('#5d6b78', color, 0.55);
    s.box(0, 0, z, bw + 0.1, 0.12, bd + 0.1, STONE).box(0, 0.12, z, bw, bh, bd, wall).box(0, bh + 0.08, z, bw + 0.08, 0.07, bd + 0.08, STONE);
    windows(s, 0, 0.35, z, bw * 0.95, bd + 0.04, Math.round(bw / 0.36), 0.14);
    s.gable(0, bh + 0.14, z, bw, 0.45, bd, roof, wall);
    const front = z + bd / 2;
    s.box(0, 0.06, front + 0.03, 0.28, 0.5, 0.05, DARK).box(0, 0, front + 0.14, 0.6, 0.07, 0.25, STONE);
    if (columns) {
      for (const x of [-0.42, -0.2, 0.2, 0.42]) s.cyl(x, 0, front + 0.2, 0.05, 0.06, bh, 8, '#f4efe4');
      s.gable(0, bh, front + 0.1, 1.05, 0.32, 0.35, roof, '#f4efe4', true);
    }
    if (tower) s.box(0, bh, z, 0.44, 0.95, 0.44, wall).box(0, bh + 0.95, z, 0.52, 0.06, 0.52, STONE).cone(0, bh + 1.01, z, 0.38, 0.55, 4, roof, Math.PI / 4).cyl(0, bh + 0.7, z + 0.2, 0.12, 0.12, 0.04, 10, '#ffffff', Math.PI / 2);
    for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) s.ball(x, 0.15, d / 2 - 0.25, 0.15, '#5b8f4b');
    return s;
  },

  church(s, w, d, { color }) {
    yard(s, w, d, '#b9c48c');
    const wall = mix('#f4eee0', color, 0.2);
    const roof = '#5b4a45';
    s.box(0, 0, 0.35, 1.05, 0.85, 1.75, wall).gable(0, 0.85, 0.35, 1.05, 0.65, 1.75, roof, wall, true);
    for (const z of [-0.2, 0.3, 0.8]) for (const x of [-0.53, 0.53]) s.box(x, 0.28, z, 0.03, 0.4, 0.15, '#41607a');
    s.box(0, 0, -0.85, 0.72, 1.75, 0.72, wall).box(0, 1.75, -0.85, 0.8, 0.07, 0.8, STONE).cone(0, 1.82, -0.85, 0.55, 1.25, 4, roof, Math.PI / 4);
    s.box(0, 1.25, -0.85, 0.78, 0.26, 0.2, '#41372f').box(0, 1.25, -0.85, 0.2, 0.26, 0.78, '#41372f');
    s.box(0, 3.05, -0.85, 0.03, 0.26, 0.03, '#e0b84a').box(0, 3.17, -0.85, 0.15, 0.03, 0.03, '#e0b84a');
    s.box(0, 0, 1.24, 0.3, 0.5, 0.05, DARK);
    for (const [x, z] of [[-0.75, 0.9], [0.75, 0.4], [0.75, 1.1]]) s.cyl(x, 0, z, 0.04, 0.05, 0.25, 5, WOOD).ball(x, 0.45, z, 0.22, '#5f9148');
    return s;
  },

  mill(s, w, d) {
    yard(s, w, d, '#a9bb74');
    s.cyl(0, 0, -0.1, 0.5, 0.62, 0.35, 8, STONE).cyl(0, 0.35, -0.1, 0.34, 0.5, 1.15, 8, '#f0e9d8').cone(0, 1.5, -0.1, 0.44, 0.45, 8, '#7a4a35');
    s.box(0, 0, 0.45, 0.24, 0.42, 0.12, DARK).box(0, 0.85, 0.3, 0.14, 0.18, 0.05, GLASS);
    s.cyl(0, 1.45, 0.15, 0.05, 0.05, 0.38, 6, DARK, Math.PI / 2);
    PROPS.sacks(s, 0.55, 0.65);
    const sails = new Shape();
    sails.ball(0, 0, 0, 0.09, DARK);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      sails.box(0, 0, 0, 0.05, 0.98, 0.04, WOOD, 0, 0, a);
      sails.add(new THREE.BoxGeometry(0.24, 0.72, 0.02).translate(0.13, 0.6, 0), '#f6efdf', 0, 0, 0, 0, 0, a);
    }
    s.spin = { shape: sails, at: [0, 1.45, 0.55] };
    return s;
  },

  warehouse(s, w, d, { color, level = 0 }) {
    yard(s, w, d);
    const h = 0.6 + level * 0.28;
    const wall = mix(WOOD, color, 0.3);
    s.box(0, 0, -0.2, 1.65, 0.12, 1.25, STONE).box(0, 0.12, -0.2, 1.55, h, 1.15, wall).gable(0, 0.12 + h, -0.2, 1.55, 0.62, 1.15, '#8a4a36', wall);
    for (let i = 0; i < 6; i++) s.box(-0.775 + i * 0.31, 0.12, 0.38, 0.05, h, 0.03, DARK);
    s.box(0, 0.05, 0.39, 0.5, 0.5, 0.05, DARK).box(0, 0.12 + h + 0.32, 0.48, 0.06, 0.06, 0.35, DARK);
    PROPS.crates(s, -0.68, 0.7);
    if (level > 0) PROPS.barrels(s, 0.45, 0.7);
    if (level > 1) s.box(0.78, 0, -0.78, 0.04, 2.2, 0.04, DARK).box(0.98, 1.9, -0.78, 0.38, 0.24, 0.02, '#d23b3b');
    return s;
  },

  harbor(s, w, d, options) {
    RECIPES.warehouse(s, w, d, { ...options, color: '#4f6f86' });
    s.box(0.72, 0, 0.62, 0.1, 1.15, 0.1, DARK).box(0.72, 1.05, 0.85, 0.07, 0.07, 0.75, WOOD, 0, 0.25).box(0.72, 0.5, 1.12, 0.02, 0.5, 0.02, '#3a3028').box(0.72, 0.36, 1.12, 0.17, 0.16, 0.17, '#b58a55');
    return s.box(-0.8, 0, -0.8, 0.04, 2.0, 0.04, DARK).box(-0.6, 1.68, -0.8, 0.38, 0.24, 0.02, '#d23b3b').box(-0.6, 1.72, -0.785, 0.05, 0.16, 0.02, '#ffffff').box(-0.6, 1.775, -0.785, 0.16, 0.05, 0.02, '#ffffff');
  },

  pier(s) {
    for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) s.cyl(x, -1, z, 0.06, 0.06, 1.3, 6, DARK);
    for (let i = 0; i < 5; i++) s.box(0, 0.04, -0.38 + i * 0.19, 0.92, 0.06, 0.16, i % 2 ? '#a87f50' : '#b88f5e');
    return PROPS.barrels(s, -0.28, -0.25);
  },

  mine(s, w, d, { load }) {
    yard(s, w, d, '#a39c90');
    s.ball(-0.2, 0.35, -0.45, 0.62, '#8f8b84').ball(0.45, 0.25, -0.5, 0.5, '#7f7b75').ball(0.05, 0.75, -0.6, 0.42, '#a09b93');
    s.box(0, 0, 0.12, 0.5, 0.55, 0.3, '#231d1a');
    for (const x of [-0.28, 0.28]) s.box(x, 0, 0.27, 0.09, 0.62, 0.09, WOOD);
    s.box(0, 0.6, 0.27, 0.76, 0.1, 0.12, WOOD);
    for (const x of [-0.1, 0.1]) s.box(x, 0, 0.6, 0.03, 0.05, 0.75, '#5b5b60');
    for (let i = 0; i < 4; i++) s.box(0, 0, 0.35 + i * 0.18, 0.34, 0.03, 0.06, DARK);
    s.box(0, 0.08, 0.66, 0.28, 0.17, 0.34, '#5d5148').ball(0, 0.27, 0.66, 0.14, load, 0.6);
    return s.cone(-0.6, 0, 0.55, 0.26, 0.28, 7, load).cone(0.62, 0, 0.6, 0.2, 0.2, 7, '#77736c');
  },

  pit(s, w, d, { load }) {
    yard(s, w, d, mix(load, '#ffffff', 0.1));
    s.cyl(0.1, 0.03, 0.05, 0.72, 0.66, 0.05, 9, mix(load, '#2a1a10', 0.25)).cyl(0.1, 0.075, 0.05, 0.48, 0.44, 0.03, 9, mix(load, '#2a1a10', 0.5));
    s.box(-0.55, 0, -0.6, 0.55, 0.42, 0.45, WOOD).gable(-0.55, 0.42, -0.6, 0.55, 0.28, 0.45, '#7a5a40', WOOD);
    return s.cone(0.62, 0, -0.55, 0.28, 0.34, 7, load).cone(0.66, 0, 0.62, 0.2, 0.22, 7, load).box(-0.6, 0.04, 0.6, 0.3, 0.14, 0.2, WOOD, 0.4);
  },

  shipyard(s, w, d) {
    yard(s, w, d);
    s.box(-0.85, 0, -0.8, 1.0, 0.7, 1.0, WOOD).gable(-0.85, 0.7, -0.8, 1.0, 0.5, 1.0, '#7d4a38', WOOD);
    for (let i = 0; i < 6; i++) { // Schiffsrumpf auf der Helling: Kiel und Spanten
      const x = -0.95 + i * 0.38;
      const r = 0.38 - Math.abs(i - 2.5) * 0.07;
      for (const side of [1, -1]) s.box(x, 0.18, 0.55 + side * r * 0.55, 0.05, r * 1.7, 0.05, '#c49a62', 0, side * 0.45);
    }
    s.box(0, 0.12, 0.55, 2.3, 0.08, 0.09, DARK).box(0, 0.4, 0.27, 1.7, 0.06, 0.04, '#b58a55').box(0, 0.4, 0.83, 1.7, 0.06, 0.04, '#b58a55');
    s.box(1.15, 0, -0.5, 0.09, 1.7, 0.09, DARK).box(0.75, 1.62, -0.5, 1.0, 0.07, 0.07, WOOD).box(0.35, 1.1, -0.5, 0.02, 0.52, 0.02, DARK);
    return PROPS.planks(s, 0.7, -1.05);
  },
};

// Baustelle: Gerüst um das wachsende Gebäude
export function siteShape(w, d) {
  const s = new Shape();
  yard(s, w, d, '#c4a672');
  const [a, b] = [w / 2 - 0.12, d / 2 - 0.12];
  for (const x of [-a, 0, a]) for (const z of [-b, b]) s.box(x, 0, z, 0.05, 1, 0.05, WOOD);
  for (const y of [0.45, 0.9]) for (const side of [1, -1]) s.box(0, y, side * b, 2 * a, 0.04, 0.05, '#a87f50').box(side * a, y, 0, 0.05, 0.04, 2 * b, '#a87f50');
  return PROPS.planks(s, 0, b - 0.25);
}

// Form eines Gebäudes. look: Eintrag aus data/models.json (Rezept und Zutaten), options: Farbe, Rang, Zeitalter …
export function buildingShape(look, w, d, options) {
  return RECIPES[look.recipe](new Shape(), w, d, { ...look, ...options });
}

// Schiffe: Bug nach +x, Länge 1; Dampfschiff mit Kamin statt Segeln
export function shipShape(type) {
  const s = new Shape();
  const hull = type.enemy ? '#2b2422' : '#7a4f2c';
  const outline = new THREE.Shape([[-0.5, -0.13], [0.15, -0.17], [0.5, 0], [0.15, 0.17], [-0.5, 0.13]].map(([x, y]) => new THREE.Vector2(x, y)));
  const deck = new THREE.ExtrudeGeometry(outline, { depth: 0.17, bevelEnabled: false }).rotateX(-Math.PI / 2);
  s.add(deck, hull, 0, -0.05, 0);
  s.add(new THREE.ExtrudeGeometry(outline, { depth: 0.02, bevelEnabled: false }).scale(0.9, 0.85, 1).rotateX(-Math.PI / 2), '#c49a62', 0, 0.115, 0);
  s.box(-0.38, 0.12, 0, 0.2, 0.1, 0.22, hull);
  if (type.fuel && !type.weapon) {
    s.box(-0.08, 0.12, 0, 0.34, 0.12, 0.18, '#f0eadc').cyl(0, 0.24, 0, 0.045, 0.05, 0.25, 8, '#c0392b').cyl(0, 0.46, 0, 0.047, 0.047, 0.05, 8, '#2a2a2a');
    s.smoke.push([0, 0.52, 0]);
    return s;
  }
  const masts = type.capacity > 60 || type.weapon ? [-0.18, 0.16] : [0.02];
  for (const x of masts) {
    s.cyl(x, 0.12, 0, 0.012, 0.018, 0.72, 5, DARK);
    s.box(x + 0.03, 0.28, 0, 0.02, 0.3, 0.42, type.color || '#f1e3c6').box(x + 0.03, 0.61, 0, 0.02, 0.15, 0.3, type.color || '#f1e3c6');
  }
  return s.box(masts.at(-1) - 0.05, 0.8, 0, 0.12, 0.05, 0.01, type.enemy ? '#111111' : '#d23b3b');
}

export function cartShape(loaded) {
  const s = new Shape().box(0, 0.1, 0, 0.32, 0.08, 0.2, '#9a6a3a');
  for (const x of [-0.1, 0.1]) for (const z of [-0.12, 0.12]) s.cyl(x, 0.07, z - 0.015, 0.07, 0.07, 0.03, 8, '#4a3322', Math.PI / 2);
  s.box(0.27, 0.05, 0, 0.14, 0.14, 0.1, '#8a5a3a').box(0.36, 0.14, 0, 0.09, 0.09, 0.07, '#7a4c30'); // Zugtier
  if (loaded) s.box(-0.05, 0.18, 0, 0.13, 0.11, 0.14, '#e2c07c').box(0.08, 0.18, 0, 0.09, 0.08, 0.13, '#b58a55');
  return s;
}

export const crateShape = () => PROPS.crates(new Shape(), -0.1, 0);

export function traderShape() {
  const s = new Shape();
  yard(s, 2, 2, '#d8c79c');
  for (const [x, z, hex] of [[-0.45, -0.35, '#8e4fb0'], [0.5, -0.2, '#d08a2e'], [-0.1, 0.55, '#3f7fae']]) {
    for (const dx of [-0.25, 0.25]) for (const dz of [-0.2, 0.2]) s.box(x + dx, 0, z + dz, 0.04, 0.5, 0.04, DARK);
    s.cone(x, 0.48, z, 0.46, 0.35, 4, hex, Math.PI / 4).box(x, 0, z, 0.4, 0.2, 0.22, '#b58a55');
  }
  return s;
}
