// Maus und Tastatur: übersetzt Eingaben in Kamera-Aktionen. Kennt keine Spielregeln.
import { pan, screenToWorld, zoomAt } from '../core/camera.js';

const KEY_PAN = 60; // Pixel pro Tastendruck
const KEY_DIRECTIONS = {
  ArrowLeft: [1, 0], a: [1, 0],
  ArrowRight: [-1, 0], d: [-1, 0],
  ArrowUp: [0, 1], w: [0, 1],
  ArrowDown: [0, -1], s: [0, -1],
};

export function attachControls(canvas, { getCamera, setCamera, onHover, onKey }) {
  const view = () => ({ width: canvas.clientWidth, height: canvas.clientHeight });
  let drag = null;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
  });

  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      setCamera(pan(getCamera(), e.clientX - drag.x, e.clientY - drag.y));
      drag = { x: e.clientX, y: e.clientY };
    }
    const rect = canvas.getBoundingClientRect();
    const w = screenToWorld(getCamera(), e.clientX - rect.left, e.clientY - rect.top, view());
    onHover({ x: Math.floor(w.x), y: Math.floor(w.y) });
  });

  const endDrag = () => {
    drag = null;
    canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => onHover(null));

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const factor = Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.002);
      setCamera(zoomAt(getCamera(), factor, e.clientX - rect.left, e.clientY - rect.top, view()));
    },
    { passive: false },
  );

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const v = view();
    const dir = KEY_DIRECTIONS[e.key];
    if (dir) {
      setCamera(pan(getCamera(), dir[0] * KEY_PAN, dir[1] * KEY_PAN));
    } else if (e.key === '+' || e.key === '=') {
      setCamera(zoomAt(getCamera(), 1.25, v.width / 2, v.height / 2, v));
    } else if (e.key === '-') {
      setCamera(zoomAt(getCamera(), 0.8, v.width / 2, v.height / 2, v));
    } else {
      onKey(e.key);
      return;
    }
    e.preventDefault();
  });
}
