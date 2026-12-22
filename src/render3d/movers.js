// Bewegtes: Schiffe, Karren, Treibgut. Die Logik rechnet in Schritten von 0,25 s; hier wird dazwischen geglättet.
import * as THREE from 'three';
import { isExplored } from '../core/fog.js';
import { cartShape, crateShape, shipShape } from './buildings.js';

const FOLLOW = 7; // wie schnell die Anzeige der Logik folgt (1/s)
const JUMP = 4; // ab dieser Entfernung wird gesprungen (Kartenwechsel, Laden)

// Merkt sich je Objekt Ort und Richtung und zieht beide sanft nach.
function createFollower() {
  const states = new WeakMap();
  return (o, x, y, heading, dt) => {
    let s = states.get(o);
    if (!s || Math.hypot(x - s.x, y - s.y) > JUMP) states.set(o, (s = { x, y, heading: heading ?? 0 }));
    const f = Math.min(1, dt * FOLLOW);
    const [dx, dy] = [x - s.x, y - s.y];
    s.x += dx * f;
    s.y += dy * f;
    const target = heading ?? (Math.hypot(dx, dy) > 0.03 ? Math.atan2(dy, dx) : s.heading);
    const turn = Math.atan2(Math.sin(target - s.heading), Math.cos(target - s.heading));
    s.heading += turn * Math.min(1, dt * 4);
    return s;
  };
}

export function createShips(scene, data, material) {
  const follow = createFollower();
  const geometries = {};
  const shapes = {};
  const objects = new Map(); // Transportmittel → Mesh
  const wakeMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
  const wakeShape = new THREE.BufferGeometry();
  wakeShape.setAttribute('position', new THREE.Float32BufferAttribute([0.3, 0, 0, -1.3, 0, 0.36, -1.0, 0, 0.14, 0.3, 0, 0, -1.0, 0, -0.14, -1.3, 0, -0.36], 3));
  wakeMaterial.side = THREE.DoubleSide;
  let shown = [];

  function update(game, dt, time, active) {
    shown = [];
    const seen = new Set();
    for (const t of active ? [...game.transports, ...game.pirates.filter((p) => isExplored(game, p.x, p.y))] : []) {
      if (t.away || t.voyage) continue; // ausserhalb der Karte
      seen.add(t);
      const type = data.transportById[t.type];
      if (!geometries[t.type]) geometries[t.type] = (shapes[t.type] = shipShape(type)).geometry();
      if (!objects.has(t)) {
        const mesh = new THREE.Mesh(geometries[t.type], material);
        mesh.castShadow = true;
        const wake = new THREE.Mesh(wakeShape, wakeMaterial);
        wake.renderOrder = 2;
        mesh.add(wake);
        scene.add(mesh);
        objects.set(t, mesh);
      }
      const mesh = objects.get(t);
      const next = t.path[0];
      const s = follow(t, t.x, t.y, next ? Math.atan2(next.y + 0.5 - t.y, next.x + 0.5 - t.x) : null, dt);
      const length = 1.4 + Math.min(1.6, type.capacity / 80);
      mesh.position.set(s.x, 0.03 + Math.sin(time * 1.6 + t.id) * 0.02, s.y);
      mesh.rotation.set(Math.sin(time * 1.1 + t.id) * 0.03, -s.heading, 0, 'YXZ');
      mesh.scale.setScalar(length);
      mesh.children[0].visible = !!next;
      shown.push({ transport: t, type, x: s.x, y: s.y, length, smoke: next ? shapes[t.type].smoke : [], heading: s.heading });
    }
    for (const [t, mesh] of objects) if (!seen.has(t)) { scene.remove(mesh); objects.delete(t); }
  }
  return {
    update,
    visible: () => shown,
    positionOf: (t) => shown.find((s) => s.transport === t),
  };
}

// Karren und Treibgut: gleiche Formen, viele Exemplare
export function createCarts(scene, material, setInstances) {
  const follow = createFollower();
  const forms = { empty: cartShape(false).geometry(), loaded: cartShape(true).geometry(), crate: crateShape().geometry() };
  const parts = Object.fromEntries(Object.entries(forms).map(([k, geometry]) => [k, [{ geometry, material }]]));
  const up = new THREE.Vector3(0, 1, 0);
  const matrix = (x, y, z, angle) => new THREE.Matrix4().makeRotationAxis(up, angle).setPosition(x, y, z);
  return (game, dt, time, ground, zoom) => {
    const lists = { empty: [], loaded: [], crate: [] };
    if (zoom >= 7) {
      for (const c of game.carts || []) {
        const s = follow(c, c.x, c.y, null, dt);
        lists[c.cargo ? 'loaded' : 'empty'].push(matrix(s.x, Math.max(0, ground.heightAt(s.x, s.y)) + 0.03, s.y, -s.heading));
      }
    }
    for (const f of game.flotsam) if (isExplored(game, f.x, f.y)) lists.crate.push(matrix(f.x, -0.06 + Math.sin(time * 2 + f.x) * 0.02, f.y, f.x));
    for (const [k, list] of Object.entries(lists)) setInstances(`mover/${k}`, parts[k], list);
  };
}
