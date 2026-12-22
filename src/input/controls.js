// Maus und Tastatur: übersetzt Eingaben in Kamera-Aktionen und Kachel-Aktionen.
// Kennt keine Spielregeln.

const KEY_PAN = 60; // Pixel pro Tastendruck
const TURN_PER_PIXEL = 0.006; // Drehung beim Ziehen mit der mittleren Maustaste
const DRAG_THRESHOLD = 4; // ab so vielen Pixeln gilt ein Klick als Ziehen
const KEY_DIRECTIONS = {
  ArrowLeft: [1, 0], a: [1, 0],
  ArrowRight: [-1, 0], d: [-1, 0],
  ArrowUp: [0, 1], w: [0, 1],
  ArrowDown: [0, -1], s: [0, -1],
};

// Kacheln von a nach b, jeweils nur waagrecht oder senkrecht benachbart (für Wege).
export function tilesBetween(a, b) {
  const tiles = [];
  let { x, y } = a;
  while (x !== b.x || y !== b.y) {
    if (Math.abs(b.x - x) >= Math.abs(b.y - y)) x += Math.sign(b.x - x);
    else y += Math.sign(b.y - y);
    tiles.push({ x, y });
  }
  return tiles;
}

// handlers: projection() → { screenToWorld, pan, zoomAt, rotate? } der aktuellen Ansicht, getCamera, setCamera, canPaint, canSelectArea, onTile(tile), onArea(from, to, done),
// onRightClick(tile), onCancel(), onHover(tile), onKey(key)
export function attachControls(canvas, handlers) {
  const view = () => ({ width: canvas.clientWidth, height: canvas.clientHeight });
  const tileAtPointer = (e) => {
    const rect = canvas.getBoundingClientRect();
    const w = handlers.projection().screenToWorld(handlers.getCamera(), e.clientX - rect.left, e.clientY - rect.top, view());
    return { x: Math.floor(w.x), y: Math.floor(w.y) };
  };
  let drag = null;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 1) e.preventDefault(); // kein Autoscroll mit der mittleren Maustaste
    canvas.setPointerCapture(e.pointerId);
    const painting = e.button === 0 && handlers.canPaint(); // Wege ziehen, flächig abreissen
    const area = e.button === 0 && !painting && handlers.canSelectArea(e); // Rechteck aufziehen (Kopieren, Schiffe wählen)
    drag = { button: e.button, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, moved: false, painting, area };
    if (area) {
      drag.from = tileAtPointer(e);
      handlers.onArea(drag.from, drag.from, false);
    } else if (painting) {
      drag.lastTile = tileAtPointer(e);
      handlers.onTile(drag.lastTile);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const tile = tileAtPointer(e);
    handlers.onHover(tile);
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_THRESHOLD) drag.moved = true;
    if (drag.area) {
      handlers.onArea(drag.from, tile, false);
    } else if (drag.painting) {
      if (tile.x !== drag.lastTile.x || tile.y !== drag.lastTile.y) {
        tilesBetween(drag.lastTile, tile).forEach(handlers.onTile);
        drag.lastTile = tile;
      }
    } else if (drag.moved) {
      canvas.classList.add('dragging');
      const { pan, rotate } = handlers.projection();
      if (drag.button === 1 && rotate) handlers.setCamera(rotate(handlers.getCamera(), (drag.x - e.clientX) * TURN_PER_PIXEL));
      else handlers.setCamera(pan(handlers.getCamera(), e.clientX - drag.x, e.clientY - drag.y, view()));
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });

  canvas.addEventListener('pointerup', (e) => {
    if (drag?.area) {
      handlers.onArea(drag.from, tileAtPointer(e), true);
    } else if (drag && !drag.moved && !drag.painting) {
      if (drag.button === 0) handlers.onTile(tileAtPointer(e));
      if (drag.button === 2) handlers.onRightClick(tileAtPointer(e));
    }
    drag = null;
    canvas.classList.remove('dragging');
  });
  canvas.addEventListener('pointercancel', () => {
    if (drag?.area) handlers.onCancel();
    drag = null;
    canvas.classList.remove('dragging');
  });
  canvas.addEventListener('pointerleave', () => handlers.onHover(null));

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const factor = Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.002);
      handlers.setCamera(handlers.projection().zoomAt(handlers.getCamera(), factor, e.clientX - rect.left, e.clientY - rect.top, view()));
    },
    { passive: false },
  );

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
    const v = view();
    const { pan, zoomAt, rotate } = handlers.projection();
    const dir = KEY_DIRECTIONS[e.key];
    if (dir) {
      handlers.setCamera(pan(handlers.getCamera(), dir[0] * KEY_PAN, dir[1] * KEY_PAN, v));
    } else if (e.key === '+' || e.key === '=') {
      handlers.setCamera(zoomAt(handlers.getCamera(), 1.25, v.width / 2, v.height / 2, v));
    } else if (e.key === '-') {
      handlers.setCamera(zoomAt(handlers.getCamera(), 0.8, v.width / 2, v.height / 2, v));
    } else if (rotate && (e.key === ',' || e.key === '.')) {
      handlers.setCamera(rotate(handlers.getCamera(), ((e.key === ',' ? 1 : -1) * Math.PI) / 4));
    } else if (e.key === 'Escape') {
      handlers.onCancel();
    } else {
      handlers.onKey(e.key);
      return;
    }
    e.preventDefault();
  });
}
