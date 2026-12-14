import test from 'node:test';
import assert from 'node:assert/strict';
import { clampToWorld, pan, screenToWorld, worldToScreen, zoomAt, ZOOM_LIMITS } from '../src/core/camera.js';

const view = { width: 800, height: 600 };
const camera = { x: 50, y: 40, zoom: 10 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('Bildschirmmitte zeigt auf den Kamera-Mittelpunkt', () => {
  assert.deepEqual(screenToWorld(camera, 400, 300, view), { x: 50, y: 40 });
});

test('screenToWorld und worldToScreen sind umkehrbar', () => {
  const w = screenToWorld(camera, 123, 456, view);
  const s = worldToScreen(camera, w.x, w.y, view);
  near(s.x, 123);
  near(s.y, 456);
});

test('pan verschiebt entgegen der Mausbewegung und verändert die Eingabe nicht', () => {
  const moved = pan(camera, 100, -50);
  assert.deepEqual(moved, { x: 40, y: 45, zoom: 10 });
  assert.deepEqual(camera, { x: 50, y: 40, zoom: 10 });
});

test('zoomAt hält den Punkt unter dem Mauszeiger fest', () => {
  const before = screenToWorld(camera, 650, 120, view);
  const zoomed = zoomAt(camera, 2, 650, 120, view);
  const after = screenToWorld(zoomed, 650, 120, view);
  assert.equal(zoomed.zoom, 20);
  near(after.x, before.x);
  near(after.y, before.y);
});

test('zoomAt bleibt in den Grenzen', () => {
  assert.equal(zoomAt(camera, 1000, 0, 0, view).zoom, ZOOM_LIMITS.max);
  assert.equal(zoomAt(camera, 0.0001, 0, 0, view).zoom, ZOOM_LIMITS.min);
});

test('clampToWorld hält den Mittelpunkt auf der Karte', () => {
  assert.deepEqual(clampToWorld({ x: -5, y: 500, zoom: 4 }, { width: 160, height: 160 }), { x: 0, y: 160, zoom: 4 });
});
