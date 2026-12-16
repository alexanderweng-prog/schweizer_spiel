// Kamera: Mittelpunkt (x, y) in Kachel-Koordinaten, zoom = Pixel pro Kachel.
// Alle Funktionen geben eine neue Kamera zurück und verändern die alte nicht.

export const ZOOM_LIMITS = { min: 2, max: 48 };

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function screenToWorld(camera, sx, sy, view) {
  return {
    x: camera.x + (sx - view.width / 2) / camera.zoom,
    y: camera.y + (sy - view.height / 2) / camera.zoom,
  };
}

export function worldToScreen(camera, wx, wy, view) {
  return {
    x: (wx - camera.x) * camera.zoom + view.width / 2,
    y: (wy - camera.y) * camera.zoom + view.height / 2,
  };
}

// Verschieben um Bildschirmpixel (z. B. Mausbewegung beim Ziehen).
export function pan(camera, dxScreen, dyScreen) {
  return { ...camera, x: camera.x - dxScreen / camera.zoom, y: camera.y - dyScreen / camera.zoom };
}

// Zoomen so, dass der Punkt unter dem Mauszeiger an derselben Stelle bleibt.
export function zoomAt(camera, factor, sx, sy, view, limits = ZOOM_LIMITS) {
  const zoom = clamp(camera.zoom * factor, limits.min, limits.max);
  const anchor = screenToWorld(camera, sx, sy, view);
  return {
    zoom,
    x: anchor.x - (sx - view.width / 2) / zoom,
    y: anchor.y - (sy - view.height / 2) / zoom,
  };
}

// Mittelpunkt innerhalb einer Karte halten (Welt oder eine Karte aus world.maps mit x, y).
export function clampToWorld(camera, area) {
  const x0 = area.x || 0;
  const y0 = area.y || 0;
  return { ...camera, x: clamp(camera.x, x0, x0 + area.width), y: clamp(camera.y, y0, y0 + area.height) };
}
