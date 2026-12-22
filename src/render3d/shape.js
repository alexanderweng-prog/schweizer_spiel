// Baukasten: setzt einfache Körper (Kasten, Dach, Zylinder, Kegel, Kugel) zu einer Geometrie mit Farben zusammen.
// Koordinaten: Ursprung in der Mitte der Grundfläche, y nach oben, Vorderseite nach +z. y ist immer die Unterkante
// (bei ball die Mitte). Jede Methode gibt die Form zurück, damit man verketten kann.
import * as THREE from 'three';

const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const one = new THREE.Vector3(1, 1, 1);

export class Shape {
  positions = [];
  colors = [];
  smoke = []; // Schornsteinöffnungen [x, y, z]
  spin = null; // { shape, at: [x, y, z] } drehender Teil (Mühlenflügel)

  add(geometry, hex, x = 0, y = 0, z = 0, rotY = 0, rotX = 0, rotZ = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(euler.set(rotX, rotY, rotZ, 'YXZ')), one);
    g.applyMatrix4(matrix);
    const c = new THREE.Color(hex);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      this.positions.push(p.getX(i), p.getY(i), p.getZ(i));
      this.colors.push(c.r, c.g, c.b);
    }
    return this;
  }

  box(x, y, z, w, h, d, hex, rotY = 0, rotX = 0, rotZ = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), hex, x, y, z, rotY, rotX, rotZ);
  }
  cyl(x, y, z, top, bottom, h, sides, hex, rotX = 0, rotZ = 0) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0), hex, x, y, z, 0, rotX, rotZ);
  }
  cone(x, y, z, r, h, sides, hex, rotY = 0) {
    return this.add(new THREE.ConeGeometry(r, h, sides).translate(0, h / 2, 0), hex, x, y, z, rotY);
  }
  ball(x, y, z, r, hex, flatY = 1, flatZ = 1) {
    return this.add(new THREE.IcosahedronGeometry(r, 0).scale(1, flatY, flatZ), hex, x, y, z);
  }

  // Satteldach über w × d, First entlang x (alongZ: entlang z), mit Überstand und Giebeln in Wandfarbe
  gable(x, y, z, w, h, d, hex, wall, alongZ = false, over = 0.07) {
    if (alongZ) [w, d] = [d, w];
    const rot = alongZ ? Math.PI / 2 : 0;
    const slope = Math.hypot(d / 2, h);
    const angle = Math.atan2(h, d / 2);
    const tris = new THREE.BufferGeometry();
    const [a, b] = [w / 2, d / 2];
    tris.setAttribute('position', new THREE.Float32BufferAttribute([a, 0, b, a, 0, -b, a, h, 0, -a, 0, -b, -a, 0, b, -a, h, 0], 3));
    this.add(tris, wall, x, y, z, rot);
    for (const side of [1, -1]) {
      const plate = new THREE.BoxGeometry(w + 2 * over, 0.05, slope + over).translate(0, 0.025, (slope + over) / 2);
      plate.rotateX(angle).translate(0, h, 0);
      if (side < 0) plate.rotateY(Math.PI);
      this.add(plate, hex, x, y, z, rot);
    }
    return this;
  }

  chimney(x, y, z, h, size, hex) {
    this.box(x, y, z, size, h, size, hex).box(x, y + h, z, size * 1.3, 0.05, size * 1.3, '#4a4340');
    this.smoke.push([x, y + h + 0.05, z]);
    return this;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals(); // ohne Index: jede Fläche für sich, also kantig
    return g;
  }
}
