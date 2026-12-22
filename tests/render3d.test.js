import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { loadData } from './helpers.js';
import { createGame } from '../src/core/game.js';
import { homeTerritory } from '../src/core/world.js';
import { pan, rotate, screenToWorld, worldToScreen, zoomAt } from '../src/render3d/cameraRig.js';
import { createGround } from '../src/render3d/ground.js';

const view = { width: 1200, height: 800 };
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('3D-Kamera: Bildmitte zeigt die Kameramitte, hin und zurück ergibt denselben Punkt', () => {
  for (const yaw of [0, 0.7, 2.5, -1.2]) {
    const camera = { x: 40, y: 25, zoom: 20, yaw };
    const mid = screenToWorld(camera, 600, 400, view);
    near(mid.x, 40);
    near(mid.y, 25);
    const p = screenToWorld(camera, 210, 640, view);
    const s = worldToScreen(camera, p.x, p.y, view);
    near(s.x, 210);
    near(s.y, 640);
  }
});

test('3D-Kamera: ohne Drehung liegt Osten rechts und Süden unten', () => {
  const camera = { x: 0, y: 0, zoom: 20 };
  assert.ok(worldToScreen(camera, 5, 0, view).x > 600);
  assert.ok(worldToScreen(camera, 0, 5, view).y > 400);
  near(worldToScreen(camera, 5, 0, view).x, 700);
});

test('3D-Kamera: Zoom hält den Punkt unter der Maus, Verschieben folgt der Maus, auch gedreht', () => {
  const camera = rotate({ x: 10, y: 10, zoom: 20 }, 1);
  const before = screenToWorld(camera, 300, 200, view);
  const zoomed = screenToWorld(zoomAt(camera, 1.5, 300, 200, view), 300, 200, view);
  near(before.x, zoomed.x);
  near(before.y, zoomed.y);
  const moved = screenToWorld(pan(camera, 50, -30, view), 650, 370, view);
  near(moved.x, 10);
  near(moved.y, 10);
});

test('Geländehöhe: Land über Wasser, Meer darunter; der Mausstrahl trifft das Gelände', () => {
  const data = loadData();
  const game = createGame('hoehe', data);
  const t = homeTerritory(game.world);
  const ground = createGround(game.world, data.models.terrain);
  ground.chunkOf(t);
  t.terrain.forEach((id, i) => {
    const h = ground.heightAt(t.x + (i % t.width) + 0.5, t.y + Math.floor(i / t.width) + 0.5);
    assert.equal(h > 0, id !== 'sea' && id !== 'lake', `${id}: ${h}`);
  });
  const i = t.terrain.indexOf('mountain');
  const [x, y] = [t.x + (i % t.width) + 0.5, t.y + Math.floor(i / t.width) + 0.5];
  const camera = { x, y, zoom: 30 };
  const s = worldToScreen(camera, x, y, view, ground.heightAt(x, y) - 0.1); // knapp unter dem Gipfel
  const hit = screenToWorld(camera, s.x, s.y, view, ground.heightAt);
  assert.ok(ground.heightAt(hit.x, hit.y) > 0.3);
  assert.ok(hit.y - y > -0.2, 'getroffen wird der Punkt selbst oder etwas davor');
});

test('models.json: jedes Gelände hat eine Höhe, jedes Gebäude ein Aussehen, jede Modelldatei existiert', () => {
  const data = loadData();
  const { terrain, categories, buildings, files } = data.models;
  for (const t of data.terrain) assert.ok(terrain[t.id]?.color, t.id);
  for (const b of data.buildings) if (!b.road) assert.ok(buildings[b.id] || categories[b.category], b.id);
  for (const id of Object.keys(buildings)) assert.ok(data.buildingById[id], `unbekanntes Gebäude ${id}`);
  for (const [key, def] of Object.entries(files)) {
    const [id, tier, era] = key.split('/');
    assert.ok(data.buildingById[id], key);
    if (tier) assert.ok(data.tierById[tier], key);
    if (era) assert.ok(data.eraById[era], key);
    assert.ok(existsSync(new URL(`../${def.file}`, import.meta.url)), def.file);
  }
});
