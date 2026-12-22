// Gelände-Meshes (eines je Gebiet), Bewuchs und Gestein, Wege.
import * as THREE from 'three';
import { hash } from '../render/sprites.js';
import { SEA_FLOOR } from './ground.js';
import { Shape } from './shape.js';

const color = (hex) => new THREE.Color(hex);
const SNOW = color('#f7f9fb');
const OUTER = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // Nachbar je Dreieck: Norden, Osten, Süden, Westen

export function terrainMesh(chunk, models) {
  const { x: x0, y: y0, w, h, terrain, resource, center, corner } = chunk;
  const base = Object.fromEntries(Object.entries(models.terrain).map(([id, d]) => [id, color(d.color)]));
  const [sand, shallow, deep] = ['color', 'shallow', 'deep'].map((k) => color(models.terrain.sea[k]));
  // Meeresboden: Farbe nach Tiefe des Eckpunkts, damit das Wasser weich dunkler wird
  const seabed = (height, out) => {
    const f = Math.min(1, Math.max(0, height / SEA_FLOOR));
    return f < 0.3 ? out.copy(sand).lerp(shallow, f / 0.3) : out.copy(shallow).lerp(deep, (f - 0.3) / 0.7);
  };
  const tint = Object.fromEntries(Object.entries(models.resources).filter(([, r]) => r.tint).map(([id, r]) => [id, [color(r.tint), r.strong ? 0.75 : 0.4]]));
  const tileColor = (i, out) => {
    out.copy(base[terrain[i]]);
    const t = tint[resource[i]];
    if (t) out.lerp(...t);
    return out;
  };

  const positions = new Float32Array(w * h * 36);
  const colors = new Float32Array(w * h * 36);
  const [c, n] = [new THREE.Color(), new THREE.Color()];
  let p = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const k = y * (w + 1) + x;
      const pts = [
        [x, corner[k], y], [x + 1, corner[k + 1], y], [x + 1, corner[k + w + 2], y + 1], [x, corner[k + w + 1], y + 1],
      ];
      for (let side = 0; side < 4; side++) {
        const a = pts[side];
        const b = pts[(side + 1) % 4];
        tileColor(i, c);
        const nx = x + OUTER[side][0];
        const ny = y + OUTER[side][1];
        if (nx >= 0 && ny >= 0 && nx < w && ny < h) c.lerp(tileColor(ny * w + nx, n), 0.35); // weicher Übergang zur Nachbarkachel
        const top = (a[1] + b[1] + center[i]) / 3;
        if (terrain[i] === 'mountain' && top > models.terrain.mountain.snow) c.lerp(SNOW, 0.85);
        c.multiplyScalar(0.94 + 0.12 * hash(x0 + x, y0 + y, 20 + side));
        for (const v of [[x + 0.5, center[i], y + 0.5], b, a]) {
          positions.set(v, p);
          if (terrain[i] === 'sea') seabed(v[1], c);
          colors.set([c.r, c.g, c.b], p);
          p += 3;
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.position.set(x0, 0, y0);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// Kleine Formen, die viele Male auf dem Gelände stehen. Weiss = wird je Exemplar eingefärbt.
const PROPS = {
  conifer: () => new Shape().cyl(0, 0, 0, 0.05, 0.06, 0.2, 5, '#8a7a6a').cone(0, 0.15, 0, 0.27, 0.42, 6, '#d8d8d8').cone(0, 0.38, 0, 0.2, 0.36, 6, '#ececec').cone(0, 0.58, 0, 0.12, 0.28, 6, '#ffffff'),
  broadleaf: () => new Shape().cyl(0, 0, 0, 0.05, 0.07, 0.3, 5, '#a08a70').ball(0, 0.48, 0, 0.27, '#f0f0f0').ball(0.14, 0.38, 0.08, 0.17, '#dcdcdc'),
  rock: () => new Shape().ball(0, 0.08, 0, 0.2, '#ffffff', 0.75).ball(0.2, 0.03, 0.12, 0.11, '#dddddd', 0.8),
  tuft: () => new Shape().cone(0, 0, 0, 0.05, 0.2, 3, '#ffffff').cone(0.07, 0, 0.04, 0.04, 0.15, 3, '#e4e4e4').cone(-0.06, 0, 0.03, 0.04, 0.14, 3, '#d8d8d8'),
  flower: () => new Shape().ball(0, 0.07, 0, 0.045, '#ffffff').ball(0.18, 0.06, 0.1, 0.04, '#ffffff').ball(-0.12, 0.06, 0.16, 0.04, '#ffffff'),
  fish: () => new Shape().ball(0, 0, 0, 0.13, '#ffffff', 0.35, 0.4).cone(-0.14, -0.02, 0, 0.07, 0.05, 3, '#ffffff'),
};
const propGeometry = {};
const PROP_COLORS = {
  conifer: ['#2f6b3c', '#3a7a42', '#28603a', '#4a8547'],
  flower: ['#ffffff', '#ffd95e', '#f2a0b5'],
};
const COUNT = { conifer: [2, 3], broadleaf: [1, 2], rock: [1, 2], tuft: [1, 2], flower: [1, 1], fish: [1, 1] };

// Bewuchs, Gestein und Fische eines Gebiets; auf bebauten Kacheln steht nichts.
export function scatter(chunk, models, data, ground, isOccupied, material) {
  const lists = {};
  chunk.resource.forEach((id, i) => {
    if (!id) return;
    const x = chunk.x + (i % chunk.w);
    const y = chunk.y + Math.floor(i / chunk.w);
    if (isOccupied(x, y)) return;
    const prop = models.resources[id]?.prop || (models.resources[id] ? null : 'rock');
    if (!prop) return;
    const [min, max] = COUNT[prop];
    const count = min + Math.floor(hash(x, y, 30) * (max - min + 1));
    for (let j = 0; j < count; j++) {
      // Plätze reihum in Viertel der Kachel, damit sich Bäume nicht durchdringen
      const q = (j + Math.floor(hash(x, y, 31) * 4)) % 4;
      const px = x + 0.12 + (q % 2) * 0.45 + hash(x, y, 32 + j) * 0.3;
      const py = y + 0.12 + (q >> 1) * 0.45 + hash(x, y, 42 + j) * 0.3;
      (lists[prop] ||= []).push({ px, py, r: hash(x, y, 52 + j), color: data.resourceById[id].color });
    }
  });
  const group = new THREE.Group();
  const [m, q, up, c] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Color()];
  for (const [prop, list] of Object.entries(lists)) {
    propGeometry[prop] ||= PROPS[prop]().geometry();
    const mesh = new THREE.InstancedMesh(propGeometry[prop], material, list.length);
    list.forEach((s, i) => {
      const size = 0.75 + s.r * 0.5;
      q.setFromAxisAngle(up, s.r * 37);
      m.compose(new THREE.Vector3(s.px, prop === 'fish' ? -0.05 : ground.heightAt(s.px, s.py), s.py), q, new THREE.Vector3(size, size, size));
      mesh.setMatrixAt(i, m);
      const palette = PROP_COLORS[prop];
      c.set(palette ? palette[Math.floor(s.r * palette.length)] : s.color).multiplyScalar(0.9 + s.r * 0.25);
      mesh.setColorAt(i, c);
    });
    mesh.castShadow = ['conifer', 'broadleaf', 'rock'].includes(prop);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// Alle Wege als ein Mesh, das auf dem Gelände liegt: Mitte und Äste zu den Nachbarn.
export function roadMesh(roads, linkAt, ground, material) {
  const W = 0.24; // Abstand des Wegrands vom Kachelrand
  const LIFT = 0.025;
  const stone = color('#c9b48c');
  const positions = [];
  const colors = [];
  const c = new THREE.Color();
  for (const b of roads) {
    const at = (u, v) => [b.x + u, ground.heightAt(b.x + u, b.y + v) + LIFT, b.y + v];
    const tri = (tone, ...pts) => pts.forEach((p) => {
      positions.push(...p);
      colors.push(tone.r, tone.g, tone.b);
    });
    c.copy(stone).multiplyScalar(0.95 + 0.1 * hash(b.x, b.y, 60));
    const [a, z] = [W, 1 - W];
    const mid = at(0.5, 0.5);
    const ring = [at(a, a), at(a, z), at(z, z), at(z, a)];
    ring.forEach((p, i) => tri(c, mid, p, ring[(i + 1) % 4]));
    const arm = (p, q, r, s) => { tri(c, p, q, r); tri(c, p, r, s); };
    if (linkAt(b.x - 1, b.y)) arm(at(0.0001, a), at(0.0001, z), at(a, z), at(a, a));
    if (linkAt(b.x + 1, b.y)) arm(at(z, a), at(z, z), at(0.9999, z), at(0.9999, a));
    if (linkAt(b.x, b.y - 1)) arm(at(a, 0.0001), at(a, a), at(z, a), at(z, 0.0001));
    if (linkAt(b.x, b.y + 1)) arm(at(a, z), at(a, 0.9999), at(z, 0.9999), at(z, z));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

// Meer einer Karte: Boden in der Tiefe und durchsichtige Wasserfläche mit Wellen; Nebel deckt Unerkundetes zu.
export function createSea(models) {
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
  const floor = new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ color: models.terrain.sea.deep }));
  const uniforms = {
    time: { value: 0 },
    fog: { value: null },
    fogSize: { value: new THREE.Vector2(1, 1) },
    fogColor: { value: color('#9fb6c4') },
    shallow: { value: color('#3fa3b5') },
    sky: { value: color('#d6ecf5') },
    sun: { value: new THREE.Vector3(-0.5, 0.75, 0.35).normalize() },
  };
  const water = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 vPos;
      void main() { vec4 p = modelMatrix * vec4(position, 1.0); vPos = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform float time; uniform sampler2D fog; uniform vec2 fogSize;
      uniform vec3 fogColor, shallow, sky, sun; varying vec3 vPos;
      vec2 wave(vec2 p, vec2 d, float speed) { return d * cos(dot(p, d) + time * speed); }
      void main() {
        vec2 p = vPos.xz;
        float dist = length(cameraPosition - vPos);
        float calm = clamp(45.0 / dist, 0.0, 1.0);
        vec2 slope = wave(p, vec2(1.1, 0.7), 1.1) + wave(p, vec2(-0.6, 1.5), 1.4) + wave(p, vec2(2.3, -1.1), 1.9) * 0.6 + wave(p, vec2(-3.1, -2.6), 2.4) * 0.35;
        vec3 n = normalize(vec3(-slope.x * 0.07 * calm, 1.0, -slope.y * 0.07 * calm));
        vec3 v = normalize(cameraPosition - vPos);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        float glint = pow(max(dot(reflect(-sun, n), v), 0.0), 90.0) * 0.5 * calm;
        vec3 c = mix(shallow, sky, fresnel * 0.7) + glint + (n.x + n.z) * 0.12;
        float open = texture2D(fog, p / fogSize).r;
        float cloud = 0.5 + 0.5 * sin(p.x * 0.11 + sin(p.y * 0.07) * 2.0) * sin(p.y * 0.13);
        float covered = 1.0 - smoothstep(0.25, 0.85, open);
        gl_FragColor = vec4(mix(c, fogColor * (0.93 + 0.1 * cloud), covered), mix(0.5, 1.0, covered));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  water.renderOrder = 1;
  const group = new THREE.Group().add(floor, water);
  let explored = null;
  return {
    group,
    update(map, game, fogCell, time) {
      for (const [mesh, height] of [[floor, SEA_FLOOR - 0.02], [water, 0]]) {
        mesh.position.set(map.x || 0, height, map.y || 0);
        mesh.scale.set(map.width, 1, map.height);
      }
      uniforms.time.value = time;
      const { cols, rows } = game.fog;
      if (!explored || explored.image.width !== cols || explored.image.height !== rows) {
        explored?.dispose();
        explored = new THREE.DataTexture(new Uint8Array(cols * rows), cols, rows, THREE.RedFormat);
        explored.magFilter = explored.minFilter = THREE.LinearFilter;
        explored.unpackAlignment = 1;
        uniforms.fog.value = explored;
        uniforms.fogSize.value.set(cols * fogCell, rows * fogCell);
      }
      const pixels = explored.image.data;
      let changed = false;
      for (let i = 0; i < pixels.length; i++) {
        const v = game.fog.explored[i] ? 255 : 0;
        if (pixels[i] !== v) { pixels[i] = v; changed = true; }
      }
      if (changed) explored.needsUpdate = true;
    },
  };
}
