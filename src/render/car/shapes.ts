import * as THREE from 'three';

/** The surfaces a part can be made of. Every car has one material for each. */
export type Finish = 'paint' | 'shade' | 'dark' | 'glass' | 'accent' | 'neon' | 'lamp' | 'beam' | 'tail' | 'tire' | 'spokes' | 'steel';
export type Meshes = Map<Finish, THREE.BufferGeometry>;

/** A point on a surface and the direction the surface faces there. */
export interface Spot { p: THREE.Vector3; n: THREE.Vector3 }
/** A surface with two coordinates, such as along and around a car. */
export type Surface = (a: number, b: number) => Spot;

export const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const steps = (from: number, to: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/**
 * Collects triangles by finish, so that each finish ends up as one mesh. Shading is stored in the normals.
 * A flat face simply has the same normal at its three corners, so smooth and flat parts share a material.
 */
export class Shapes {
  private readonly found = new Map<Finish, { pos: number[]; normal: number[] }>();
  private mirrored = false;

  /** Everything added inside `build` also appears on the other side of the car. */
  both(build: () => void): void {
    this.mirrored = true;
    build();
    this.mirrored = false;
  }

  tri(finish: Finish, a: Spot, b: Spot, c: Spot): void {
    const face = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p));
    if (face.lengthSq() < 1e-16) return;
    // Corners run counterclockwise when seen from the side that the normals point to.
    const order = face.dot(a.n.clone().add(b.n).add(c.n)) < 0 ? [a, c, b] : [a, b, c];
    let out = this.found.get(finish);
    if (!out) this.found.set(finish, out = { pos: [], normal: [] });
    for (const { p, n } of order) { out.pos.push(p.x, p.y, p.z); out.normal.push(n.x, n.y, n.z); }
    if (!this.mirrored) return;
    for (const { p, n } of [order[0], order[2], order[1]]) { out.pos.push(-p.x, p.y, p.z); out.normal.push(-n.x, n.y, n.z); }
  }

  /** A flat triangle that faces away from `inside`. */
  flat(finish: Finish, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, inside: THREE.Vector3): void {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (n.dot(a.clone().add(b).add(c).divideScalar(3).sub(inside)) < 0) n.negate();
    this.tri(finish, { p: a, n }, { p: b, n }, { p: c, n });
  }

  quad(finish: Finish, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, inside: THREE.Vector3): void {
    this.flat(finish, a, b, c, inside);
    this.flat(finish, a, c, d, inside);
  }

  grid(finish: Finish, surface: Surface, as: number[], bs: number[]): void {
    const rows = as.map((a) => bs.map((b) => surface(a, b)));
    for (let i = 0; i < as.length - 1; i++) for (let j = 0; j < bs.length - 1; j++) {
      this.tri(finish, rows[i][j], rows[i + 1][j], rows[i + 1][j + 1]);
      this.tri(finish, rows[i][j], rows[i + 1][j + 1], rows[i][j + 1]);
    }
  }

  /** A thin panel lying on a surface, `lift` above it. Its two ends along the first coordinate may slant. */
  panel(finish: Finish, surface: Surface, from: (b: number) => number, to: (b: number) => number, bs: [number, number], lift: number, na = 8, nb = 6): void {
    this.grid(finish, (t, b) => {
      const { p, n } = surface(from(b) + (to(b) - from(b)) * t, b);
      return { p: p.clone().addScaledVector(n, lift), n };
    }, steps(0, 1, na), steps(bs[0], bs[1], nb));
  }

  /** Like a panel, but with edges that reach down to the surface. For blades and slats. */
  slab(finish: Finish, surface: Surface, from: (b: number) => number, to: (b: number) => number, bs: [number, number], lift: number, nb = 6): void {
    this.panel(finish, surface, from, to, bs, lift, 1, nb);
    const line = (a: (b: number) => number, up: number) => steps(bs[0], bs[1], nb).map((b) => { const { p, n } = surface(a(b), b); return p.clone().addScaledVector(n, up); });
    const [low, high] = [[from, to].map((a) => line(a, 0)), [from, to].map((a) => line(a, lift))];
    for (let i = 0; i < nb; i++) {
      const inside = low[0][i].clone().add(low[1][i + 1]).multiplyScalar(0.5);
      for (const k of [0, 1]) this.quad(finish, low[k][i], low[k][i + 1], high[k][i + 1], high[k][i], inside);
    }
    const middle = low[0][0].clone().add(low[1][nb]).multiplyScalar(0.5);
    for (const i of [0, nb]) this.quad(finish, low[0][i], low[1][i], high[1][i], high[0][i], middle);
  }

  /** A ready-made shape. It is shaded flat unless `smooth` is set. */
  add(finish: Finish, geometry: THREE.BufferGeometry, place = new THREE.Matrix4(), smooth = false): void {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (!smooth) g.computeVertexNormals();
    g.applyMatrix4(place);
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    const spot = (i: number): Spot => ({ p: new THREE.Vector3().fromBufferAttribute(p, i), n: new THREE.Vector3().fromBufferAttribute(n, i) });
    for (let i = 0; i < p.count; i += 3) this.tri(finish, spot(i), spot(i + 1), spot(i + 2));
  }

  box(finish: Finish, w: number, h: number, l: number, x: number, y: number, z: number, tilt = 0): void {
    this.add(finish, new THREE.BoxGeometry(w, h, l), new THREE.Matrix4().makeRotationX(tilt).setPosition(x, y, z));
  }

  /** One mesh for each finish. With `flip`, it is the mirror image. */
  meshes(flip = false): Meshes {
    const out: Meshes = new Map();
    for (const [finish, { pos, normal }] of this.found) {
      const g = new THREE.BufferGeometry();
      const swap = (v: number[]) => {
        const m: number[] = [];
        for (let i = 0; i < v.length; i += 9) for (const k of [0, 6, 3]) m.push(-v[i + k], v[i + k + 1], v[i + k + 2]);
        return m;
      };
      g.setAttribute('position', new THREE.Float32BufferAttribute(flip ? swap(pos) : pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(flip ? swap(normal) : normal, 3));
      out.set(finish, g);
    }
    return out;
  }
}
