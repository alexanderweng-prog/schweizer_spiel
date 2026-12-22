// 3D-Ansicht (Low-Poly, Three.js) mit derselben Schnittstelle wie src/render/mapRenderer.js: resize() und draw().
// Enthält keine Spielregeln; liest nur den Spielzustand. Das 2D-Canvas liegt durchsichtig darüber (overlay.js).
import * as THREE from 'three';
import { buildingAt } from '../core/game.js';
import { hash } from '../render/sprites.js';
import { siteShape, traderShape } from './buildings.js';
import { FOV, pan, pose, rotate, screenToWorld, worldToScreen, zoomAt } from './cameraRig.js';
import { createGround } from './ground.js';
import { createModels } from './models.js';
import { createCarts, createShips } from './movers.js';
import { drawOverlay } from './overlay.js';
import { createSea, roadMesh, scatter, terrainMesh } from './terrain.js';

const BACKGROUND = '#8fa8b8';
const SUN = new THREE.Vector3(-0.55, 0.8, 0.4).normalize();
const SHADOW_ZOOM = 9; // weiter weg lohnen sich Schatten nicht
const PUFFS = 4; // Rauchwolken je Kamin

export function createSceneRenderer(canvas, overlayCanvas, data) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const ctx = overlayCanvas.getContext('2d');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);
  const lens = new THREE.PerspectiveCamera(FOV, 1, 1, 1000);

  scene.add(new THREE.HemisphereLight('#dcebf7', '#8a7f62', 1.7));
  const sun = new THREE.DirectionalLight('#fff0d4', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const roadMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const smokeMaterial = new THREE.MeshLambertMaterial({ color: '#f1f1ee', transparent: true, opacity: 0.55, depthWrite: false });
  const smokeParts = [{ geometry: new THREE.IcosahedronGeometry(0.13, 0), material: smokeMaterial, noShadow: true }];
  const ghostMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.6 });

  const sea = createSea(data.models);
  scene.add(sea.group);
  let modelsVersion = 0;
  const models = createModels(data, material, () => modelsVersion++);
  const pools = new Map(); // Schlüssel → InstancedMesh je Modellteil
  const ships = createShips(scene, data, material);
  const updateCarts = createCarts(scene, material, setInstances);
  const siteShapes = {};
  const trader = [{ geometry: traderShape().geometry(), material }];

  let world = null;
  let ground = null;
  let lands = new Map(); // Gebiet → { mesh, plants, signature, territory }
  let roads = null;
  let signature = '';
  let effects = { smoke: [], spin: [] }; // Kamine und Mühlenflügel der stehenden Gebäude
  let ghost = null;
  let last = performance.now();
  let clock = 0;

  // Exemplare einer Form setzen; der Speicher wächst nach Bedarf und wird wiederverwendet.
  function setInstances(key, parts, matrices) {
    let pool = pools.get(key);
    if (!pool || pool.capacity < matrices.length || pool.parts !== parts) {
      if (!matrices.length && !pool) return;
      pool?.meshes.forEach((m) => { scene.remove(m); m.dispose(); });
      const capacity = Math.max(8, Math.ceil(matrices.length * 1.5));
      pool = {
        parts,
        capacity,
        meshes: parts.map((p) => {
          const mesh = new THREE.InstancedMesh(p.geometry, p.material, capacity);
          mesh.castShadow = !p.noShadow;
          mesh.receiveShadow = !p.noShadow;
          mesh.frustumCulled = false;
          scene.add(mesh);
          return mesh;
        }),
      };
      pools.set(key, pool);
    }
    for (const mesh of pool.meshes) {
      mesh.count = matrices.length;
      mesh.visible = matrices.length > 0;
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  function reset(game) {
    for (const land of lands.values()) removeLand(land);
    lands = new Map();
    world = game.world;
    ground = createGround(world, data.models.terrain);
    signature = '';
  }
  function removeLand({ mesh, plants }) {
    scene.remove(mesh, plants);
    mesh.geometry.dispose();
    mesh.material.dispose();
    plants.children.forEach((p) => p.dispose());
  }

  // Vorderseite zum Weg: Drehung mit den meisten Wegkacheln vor der Tür. Rechteckige Gebäude kennen nur zwei Richtungen.
  function facing(game, b) {
    const [w, h] = data.buildingById[b.type].size;
    const isRoad = (x, y) => { const n = buildingAt(game, x, y); return n && data.buildingById[n.type].road ? 1 : 0; };
    const count = (length, at) => Array.from({ length }, (_, i) => isRoad(...at(i))).reduce((a, n) => a + n, 0);
    const sides = [
      [0, count(b.w, (i) => [b.x + i, b.y + b.h])],
      [Math.PI / 2, count(b.h, (i) => [b.x + b.w, b.y + i])],
      [-Math.PI / 2, count(b.h, (i) => [b.x - 1, b.y + i])],
      [Math.PI, count(b.w, (i) => [b.x + i, b.y - 1])],
    ].filter(([angle]) => w === h || (Math.abs(Math.sin(angle)) < 0.5) === (b.w === w));
    return sides.reduce((best, s) => (s[1] > best[1] ? s : best))[0];
  }
  const up = new THREE.Vector3(0, 1, 0);
  const placeOf = (game, b, grow = 1) =>
    new THREE.Matrix4()
      .makeRotationAxis(up, facing(game, b))
      .scale(new THREE.Vector3(1, grow, 1))
      .setPosition(b.x + b.w / 2, ground.baseOf(b), b.y + b.h / 2);

  function updateBuildings(game) {
    const lists = new Map();
    const push = (key, parts, m) => {
      if (!lists.has(key)) lists.set(key, { parts, matrices: [] });
      lists.get(key).matrices.push(m);
    };
    effects = { smoke: [], spin: [] };
    const roadTiles = [];
    for (const b of game.buildings) {
      const type = data.buildingById[b.type];
      if (type.road) {
        roadTiles.push(b);
        continue;
      }
      const { key, model } = models.lookOf(b, game.era);
      if (b.site) {
        const [w, d] = type.size;
        const shape = (siteShapes[`${w}x${d}`] ||= [{ geometry: siteShape(w, d).geometry(), material }]);
        push(`site/${w}x${d}`, shape, placeOf(game, b));
        if (b.site.progress > 0.1) push(key, model.parts, placeOf(game, b, b.site.progress));
        continue;
      }
      const m = placeOf(game, b);
      push(key, model.parts, m);
      for (const p of model.smoke) effects.smoke.push({ building: b, at: new THREE.Vector3(...p).applyMatrix4(m) });
      if (model.spin) effects.spin.push({ building: b, key: `spin/${key}`, spin: model.spin, matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(...model.spin.at)), angle: hash(b.id, 1) * 6 });
    }
    const posts = world.territories.filter((t) => t.trader && !t.offMap && game.discovered.includes(t.id));
    lists.set('trader', { parts: trader, matrices: posts.map((t) => {
      const [x, y] = [t.x + t.start.x + 0.5, t.y + t.start.y + 0.5];
      return new THREE.Matrix4().setPosition(x, ground.baseOf({ x: x - 1, y: y - 1, w: 2, h: 2 }), y);
    }) });
    for (const key of pools.keys()) if (!lists.has(key) && !key.startsWith('mover/') && !key.startsWith('fx/')) setInstances(key, pools.get(key).parts, []);
    for (const [key, { parts, matrices }] of lists) setInstances(key, parts, matrices);

    if (roads) { scene.remove(roads); roads.geometry.dispose(); }
    roads = roadMesh(roadTiles, (x, y) => !!buildingAt(game, x, y), ground, roadMaterial);
    scene.add(roads);
  }

  // Gelände und Bewuchs entdeckter Gebiete; Bewuchs neu, sobald dort gebaut oder abgerissen wurde.
  function updateLands(game, map) {
    const built = {};
    for (const b of game.buildings) built[b.territoryId] = (built[b.territoryId] || '') + `${b.id},`;
    for (const t of world.territories) {
      if (t.offMap || !game.discovered.includes(t.id)) continue;
      let land = lands.get(t.id);
      if (!land) {
        land = { mesh: terrainMesh(ground.chunkOf(t), data.models), plants: new THREE.Group(), signature: null };
        scene.add(land.mesh);
        lands.set(t.id, land);
        signature = ''; // Gebäude und Händler brauchen die neuen Höhen
      }
      if (land.signature !== (built[t.id] || '')) {
        land.signature = built[t.id] || '';
        scene.remove(land.plants);
        land.plants.children.forEach((p) => p.dispose());
        land.plants = scatter(ground.chunkOf(t), data.models, data, ground, (x, y) => !!buildingAt(game, x, y), material);
        scene.add(land.plants);
      }
      land.mesh.visible = land.plants.visible = !map.id || !t.map || t.map === map.id;
    }
  }

  // Rauch und Mühlenflügel nur bei laufenden Betrieben (Wohnhäuser rauchen immer).
  function updateEffects(ui, dt, zoom) {
    const works = (b) => !ui.markers.get(b) && !b.paused;
    const puffs = [];
    if (zoom >= 14) {
      const chimneys = [
        ...effects.smoke.filter((s) => works(s.building)).map((s) => ({ ...s.at, seed: hash(s.building.id, 2), size: s.building.tier ? 0.6 : 1 })),
        ...ships.visible().flatMap((s) => s.smoke.map(([, y]) => ({ x: s.x, y: y * s.length, z: s.y, seed: 0, size: 1 }))),
      ];
      for (const c of chimneys) {
        for (let i = 0; i < PUFFS; i++) {
          const t = (clock * 0.22 + c.seed + i / PUFFS) % 1;
          const size = c.size * (0.5 + t * 1.3) * Math.min(1, (1 - t) * 4);
          puffs.push(new THREE.Matrix4().makeScale(size, size, size).setPosition(c.x + t * 0.5, c.y + t * 1.1, c.z - t * 0.15));
        }
      }
    }
    setInstances('fx/smoke', smokeParts, puffs);
    const spins = new Map();
    for (const s of effects.spin) {
      if (works(s.building)) s.angle += dt * 0.9;
      s.parts = s.spin.parts ||= [{ geometry: s.spin.geometry, material }];
      if (!spins.has(s.key)) spins.set(s.key, { parts: s.parts, matrices: [] });
      spins.get(s.key).matrices.push(s.matrix.clone().multiply(new THREE.Matrix4().makeRotationZ(s.angle)));
    }
    for (const [key, { parts, matrices }] of spins) setInstances(key, parts, matrices);
  }

  // Durchscheinendes Gebäude an der Bauposition
  function updateGhost(game, preview) {
    if (ghost) scene.remove(ghost);
    ghost = null;
    const type = preview && !preview.parts && data.buildingById[preview.type];
    if (!type || type.road) return;
    const b = { ...preview, id: 0, tier: type.tier };
    ghost = new THREE.Group();
    for (const p of models.lookOf(b, game.era).model.parts) ghost.add(new THREE.Mesh(p.geometry, p.material === material ? ghostMaterial : p.material));
    ghost.applyMatrix4(placeOf(game, b));
    scene.add(ghost);
  }

  const view = () => ({ width: overlayCanvas.clientWidth, height: overlayCanvas.clientHeight });

  function resize() {
    const { width, height } = view();
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(Math.min(2, dpr));
    renderer.setSize(width, height, false);
    overlayCanvas.width = Math.round(width * dpr);
    overlayCanvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(game, camera, ui) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!ui.paused) clock += dt;
    if (world !== game.world) reset(game);
    const map = ui.map || world;
    const isSea = (map.background || 'sea') === 'sea';
    updateLands(game, map);
    const next = `${game.era}|${modelsVersion}|${game.discovered.length}|` +
      game.buildings.map((b) => `${b.id}${b.tier || ''}${b.level || ''}${b.site ? `s${Math.floor(b.site.progress * 10)}` : ''}`).join();
    if (next !== signature) {
      signature = next;
      updateBuildings(game);
    }
    sea.group.visible = isSea;
    if (isSea) sea.update(map, game, data.rules.fogCell, clock);
    ships.update(game, dt, clock, isSea);
    updateCarts(game, dt, clock, ground, camera.zoom);
    updateEffects(ui, dt, camera.zoom);
    updateGhost(game, ui.preview);

    const size = view();
    const { position, distance } = pose(camera, size);
    lens.aspect = size.width / size.height;
    lens.near = Math.max(0.5, distance * 0.3);
    lens.far = distance * 3;
    lens.position.set(...position);
    lens.lookAt(camera.x, 0, camera.y);
    lens.updateProjectionMatrix();

    sun.castShadow = camera.zoom >= SHADOW_ZOOM;
    const reach = Math.min(90, (Math.max(size.width, size.height * 1.5) / camera.zoom) * 0.75);
    const snap = reach / 512; // in Schritten verschieben, damit Schatten beim Fahren nicht flimmern
    sun.target.position.set(Math.round(camera.x / snap) * snap, 0, Math.round(camera.y / snap) * snap);
    sun.position.copy(sun.target.position).addScaledVector(SUN, 120);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 260 });
    sun.shadow.camera.updateProjectionMatrix();
    renderer.render(scene, lens);

    ctx.clearRect(0, 0, size.width, size.height);
    drawOverlay(ctx, { game, data, ui, ground, ships, zoom: camera.zoom, project: (x, y, h) => worldToScreen(camera, x, y, size, h) });
  }

  return {
    resize,
    draw,
    animated: true, // zeichnet laufend, solange das Spiel nicht pausiert
    projection: {
      screenToWorld: (camera, sx, sy, v) => screenToWorld(camera, sx, sy, v, ground?.heightAt),
      pan, zoomAt, rotate,
    },
    dispose: () => renderer.dispose(),
  };
}
