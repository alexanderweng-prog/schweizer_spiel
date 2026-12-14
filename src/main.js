// Einstieg: lädt die Daten und verbindet Spiellogik, Darstellung und Eingabe.
import { createWorld, tileAt } from './core/world.js';
import { clampToWorld } from './core/camera.js';
import { createMapRenderer } from './render/mapRenderer.js';
import { attachControls } from './input/controls.js';
import { DATA_FILES, indexData } from './core/data.js';

const loadJson = async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} konnte nicht geladen werden`);
  return response.json();
};

const entries = await Promise.all(
  Object.entries(DATA_FILES).map(async ([key, path]) => [key, await loadJson(`data/${path}`)]),
);
const data = indexData(Object.fromEntries(entries));
const { terrain, resources, region, resourceById } = data;
const terrainName = Object.fromEntries(terrain.map((t) => [t.id, t.name]));
const resourceLabel = (r) => {
  const good = data.goodById[r.yields].name;
  return good === r.name ? r.name : `${r.name} (${good})`;
};

const canvas = document.getElementById('map');
const seedInput = document.getElementById('seed');
const info = document.getElementById('info');
const renderer = createMapRenderer(canvas, data);

let world = null;
let camera = { x: 0, y: 0, zoom: 8 };
let hover = null;
let redrawPending = false;

function requestDraw() {
  if (redrawPending) return;
  redrawPending = true;
  requestAnimationFrame(() => {
    redrawPending = false;
    renderer.draw(world, camera, hover);
  });
}

function centerOnStart() {
  const t = world.territories[0];
  camera = { ...camera, x: t.x + t.start.x + 0.5, y: t.y + t.start.y + 0.5 };
  requestDraw();
}

function newGame(seed) {
  world = createWorld(seed, region, data);
  seedInput.value = world.seed;
  history.replaceState(null, '', `?seed=${encodeURIComponent(world.seed)}`);
  centerOnStart();
  showInfo();
}

const randomSeed = () => Math.random().toString(36).slice(2, 8);

function showInfo() {
  const t = world.territories[0];
  let text = `${t.name} · Versuche bis zur fairen Karte: ${t.attempt + 1}`;
  const tile = hover && tileAt(world, hover.x, hover.y);
  if (tile) {
    text = `Kachel ${hover.x}, ${hover.y}: ${terrainName[tile.terrain]}`;
    const res = resourceById[tile.resource];
    if (res) text += ` · ${resourceLabel(res)}`;
  }
  info.textContent = text;
}

function buildLegend() {
  const legend = document.getElementById('legend');
  const entries = [...terrain.map((t) => [t.color, t.name]), ...resources.map((r) => [r.color, resourceLabel(r)])];
  for (const [color, label] of entries) {
    const item = document.createElement('li');
    item.innerHTML = `<span class="swatch" style="background:${color}"></span>`;
    item.append(label);
    legend.append(item);
  }
}

attachControls(canvas, {
  getCamera: () => camera,
  setCamera: (next) => {
    camera = clampToWorld(next, world);
    requestDraw();
  },
  onHover: (tile) => {
    hover = tile;
    showInfo();
    requestDraw();
  },
  onKey: (key) => {
    if (key === 'h' || key === ' ') centerOnStart();
    if (key === 'n') newGame(randomSeed());
  },
});

document.getElementById('load').addEventListener('click', () => newGame(seedInput.value.trim() || randomSeed()));
seedInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') newGame(seedInput.value.trim() || randomSeed());
});
document.getElementById('random').addEventListener('click', () => newGame(randomSeed()));
window.addEventListener('resize', () => {
  renderer.resize();
  requestDraw();
});

document.getElementById('server-hint').remove();
buildLegend();
renderer.resize();
newGame(new URLSearchParams(location.search).get('seed') || randomSeed());
