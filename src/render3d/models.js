// Liefert je Gebäude die Teile zum Zeichnen: ein eigenes Modell (data/models.json, `files`) oder die im Code gebaute Form.
// Schlüssel in `files`, der genaueste gewinnt: "house/tier1/medieval", "house/tier1", "house".
import * as THREE from 'three';
import { buildingShape } from './buildings.js';

const FILL = 0.94; // Anteil der Grundfläche, den ein Modell ausfüllt

// Modell auf die Grundfläche einpassen: mittig, auf dem Boden, alle Teile mit eingerechneter Lage.
function fit(scene, [w, d], { yaw = 0, scale = 1, offset = [0, 0, 0] }) {
  const root = new THREE.Group().add(scene);
  scene.rotation.y += (yaw * Math.PI) / 180;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  const f = Math.min(w / size.x, d / size.z) * FILL * scale;
  const place = new THREE.Matrix4().makeScale(f, f, f).setPosition(-mid.x * f + offset[0], -box.min.y * f + offset[1], -mid.z * f + offset[2]);
  const parts = [];
  root.traverse((o) => {
    if (o.isMesh) parts.push({ geometry: o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(place), material: o.material });
  });
  return parts;
}

export function createModels(data, material, onLoaded) {
  const { files, buildings, categories } = data.models;
  const loaded = new Map(); // Schlüssel in files → Teile
  const shapes = new Map(); // Formen aus Code
  const tierRank = (id) => data.tiers.filter((t) => t.map === data.tierById[id].map).findIndex((t) => t.id === id);
  const eraIndex = (id) => data.eras.findIndex((e) => e.id === id);

  const entries = Object.entries(files);
  if (entries.length) {
    import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
      const loader = new GLTFLoader();
      for (const [key, def] of entries) {
        loader.loadAsync(def.file).then((gltf) => {
          loaded.set(key, { parts: fit(gltf.scene, data.buildingById[key.split('/')[0]].size, def), smoke: [], spin: null });
          onLoaded();
        }).catch((error) => console.warn(`Modell ${def.file} nicht geladen, es bleibt die Ersatzform:`, error));
      }
    });
  }

  // Aussehen eines Gebäudes: { key, model: { parts, smoke, spin } }
  function lookOf(b, era) {
    const type = data.buildingById[b.type];
    for (const key of [`${b.type}/${b.tier}/${era}`, `${b.type}/${b.tier}`, b.type]) if (loaded.has(key)) return { key, model: loaded.get(key) };
    const look = buildings[b.type] || categories[type.category];
    const rank = b.tier ? tierRank(b.tier) : 0;
    const variant = b.tier ? b.id % 6 : 0;
    const key = ['form', b.type, b.tier || '', era, b.level || 0, variant].join('/');
    if (!shapes.has(key)) {
      const color = (b.tier && (data.eraById[era].houseColors?.[b.tier] || data.tierById[b.tier].color)) || type.color || '#a08060';
      const shape = buildingShape(look, ...type.size, { rank, era: eraIndex(era), color, variant, level: b.level || 0 });
      shapes.set(key, {
        parts: [{ geometry: shape.geometry(), material }],
        smoke: shape.smoke,
        spin: shape.spin && { geometry: shape.spin.shape.geometry(), at: shape.spin.at },
      });
    }
    return { key, model: shapes.get(key) };
  }
  return { lookOf };
}
