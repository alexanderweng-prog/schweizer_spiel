// Kamera schräg von oben (Perspektive), reine Mathematik ohne Three.js. Gleiche Funktionen wie src/core/camera.js,
// damit Maus und Tastatur für 2D und 3D denselben Weg nehmen.
// camera: { x, y, zoom, yaw } – Kachel in der Bildmitte, Pixel je Kachel dort, Drehung in Bogenmass (0 = Norden oben).
// Raum: Kachel (x, y) liegt bei (x, Höhe, y).

export const FOV = 30; // Grad, senkrecht
export const PITCH = (46 * Math.PI) / 180; // Winkel über dem Boden
export const ZOOM_LIMITS_3D = { min: 4, max: 110 };
const TAN = Math.tan((FOV * Math.PI) / 360);
const MAX_HEIGHT = 5; // höher ist kein Gelände
const HEIGHT_STEP = 0.02;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// Ort und Achsen der Kamera
export function pose(camera, view) {
  const yaw = camera.yaw || 0;
  const [s, c, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(PITCH), Math.cos(PITCH)];
  const distance = view.height / (2 * TAN * camera.zoom);
  return {
    distance,
    position: [camera.x + distance * s * cp, distance * sp, camera.y + distance * c * cp],
    forward: [-s * cp, -sp, -c * cp],
    right: [c, 0, -s],
    up: [-s * sp, cp, -c * sp],
  };
}

// Kachelpunkt unter dem Bildpunkt. Mit heightAt(x, y) wird das Gelände getroffen, sonst die Ebene auf Höhe 0.
export function screenToWorld(camera, sx, sy, view, heightAt = null) {
  const { position, forward, right, up } = pose(camera, view);
  const nx = ((2 * sx - view.width) / view.height) * TAN;
  const ny = ((view.height - 2 * sy) / view.height) * TAN;
  const dir = [0, 1, 2].map((i) => forward[i] + right[i] * nx + up[i] * ny);
  const at = (h) => {
    const t = (h - position[1]) / dir[1];
    return { x: position[0] + dir[0] * t, y: position[2] + dir[2] * t };
  };
  if (heightAt) {
    for (let h = MAX_HEIGHT; h > 0; h -= HEIGHT_STEP) {
      const p = at(h);
      if (heightAt(p.x, p.y) >= h) return p;
    }
  }
  return at(0);
}

export function worldToScreen(camera, wx, wy, view, height = 0) {
  const { position, forward, right, up } = pose(camera, view);
  const d = [wx - position[0], height - position[1], wy - position[2]];
  const dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
  const scale = view.height / (2 * TAN * dot(forward));
  return { x: view.width / 2 + dot(right) * scale, y: view.height / 2 - dot(up) * scale };
}

export function pan(camera, dxScreen, dyScreen, view) {
  const from = screenToWorld(camera, view.width / 2, view.height / 2, view);
  const to = screenToWorld(camera, view.width / 2 + dxScreen, view.height / 2 + dyScreen, view);
  return { ...camera, x: camera.x + from.x - to.x, y: camera.y + from.y - to.y };
}

// Zoomen so, dass der Punkt unter der Maus stehen bleibt.
export function zoomAt(camera, factor, sx, sy, view, limits = ZOOM_LIMITS_3D) {
  const next = { ...camera, zoom: clamp(camera.zoom * factor, limits.min, limits.max) };
  const before = screenToWorld(camera, sx, sy, view);
  const after = screenToWorld(next, sx, sy, view);
  return { ...next, x: camera.x + before.x - after.x, y: camera.y + before.y - after.y };
}

export const rotate = (camera, angle) => ({ ...camera, yaw: ((camera.yaw || 0) + angle) % (2 * Math.PI) });
