import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BODIES, ORIGINAL, type Look } from '../src/looks';
import { CarView } from '../src/render/car';
import { modelOf } from '../src/render/car/model';
import type { Finish, Meshes } from '../src/render/car/shapes';
import { curve, type Skin } from '../src/render/car/surface';
import { BOULDER } from '../src/render/car/boulder';
import { BRUIN } from '../src/render/car/bruin';
import { QUILL } from '../src/render/car/quill';
import { VESPER } from '../src/render/car/vesper';
import { takeFrame } from '../src/replay/frame';
import { CAR } from '../src/sim/constants';
import { v3 } from '../src/sim/math';
import { createMatch } from '../src/sim/match';
import { playing, put, run } from './helpers';

const bodies = Object.keys(BODIES) as Look['body'][];
const SKINS: Record<Look['body'], Skin> = { vesper: VESPER, bruin: BRUIN, quill: QUILL, boulder: BOULDER };
const skins = Object.entries(SKINS) as [Look['body'], Skin][];

interface Face { finish: Finish; t: THREE.Triangle; n: THREE.Vector3; mid: THREE.Vector3; box: THREE.Box3 }
function faces(meshes: Meshes): Face[] {
  const out: Face[] = [];
  for (const [finish, g] of meshes) {
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    const at = (a: typeof p, i: number) => new THREE.Vector3().fromBufferAttribute(a as THREE.BufferAttribute, i);
    for (let i = 0; i < p.count; i += 3) {
      const t = new THREE.Triangle(at(p, i), at(p, i + 1), at(p, i + 2));
      const box = new THREE.Box3().setFromPoints([t.a, t.b, t.c]);
      out.push({ finish, t, n: at(n, i).add(at(n, i + 1)).add(at(n, i + 2)).normalize(), mid: t.getMidpoint(new THREE.Vector3()), box });
    }
  }
  return out;
}

/** Faces that hang together because they share corners. */
function pieces(all: Face[]): Face[][] {
  const parent = all.map((_, i) => i);
  const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const seen = new Map<string, number>();
  all.forEach((f, i) => {
    for (const v of [f.t.a, f.t.b, f.t.c]) {
      const key = `${f.finish} ${v.toArray().map((x) => Math.round(x * 2e4))}`;
      const other = seen.get(key);
      if (other === undefined) seen.set(key, i); else parent[root(i)] = root(other);
    }
  });
  const groups = new Map<number, Face[]>();
  all.forEach((f, i) => { const r = root(i); groups.set(r, [...(groups.get(r) ?? []), f]); });
  return [...groups.values()];
}

const solid = (meshes: Meshes, only?: (f: Finish) => boolean) => [...meshes].filter(([f]) => !only || only(f)).map(([finish, g]) => {
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.name = finish;
  return m;
});

describe('every body', () => {
  it('is about as big as the box used for collisions', () => {
    for (const body of bodies) {
      const box = new THREE.Box3();
      // The height leaves out dark parts, because of the thin antenna on some bodies.
      let top = 0;
      for (const { finish, box: b } of faces(modelOf(body).body)) {
        if (finish === 'neon') continue;
        box.union(b);
        if (finish !== 'dark') top = Math.max(top, b.max.y);
      }
      expect(box.max.x, body).toBeLessThan(0.455);
      expect(box.max.x, body).toBeGreaterThan(CAR.half.x - 0.04);
      expect(top, body).toBeLessThan(0.395);
      expect(top, body).toBeGreaterThan(CAR.boxOffsetY + CAR.half.y);
      expect(box.max.z, body).toBeLessThan(0.7);
      expect(box.max.z, body).toBeGreaterThan(CAR.half.z);
      expect(-box.min.z, body).toBeLessThan(0.7);
      expect(-box.min.z, body).toBeGreaterThan(CAR.half.z);
    }
  });

  it('has headlights on both sides that can be seen from the front', () => {
    for (const body of bodies) {
      const { body: meshes } = modelOf(body);
      const all = solid(meshes);
      // From ahead and a little above, the way other players see it.
      const look = new THREE.Vector3(0, -0.35, -1).normalize();
      for (const side of [-1, 1]) {
        const seen = faces(meshes).filter((f) => f.finish === 'lamp' && f.mid.x * side > 0).flatMap((f) => [f.t.a, f.t.b, f.t.c].map((v) => v.clone().lerp(f.mid, 0.3))).some((v) => {
          const hit = new THREE.Raycaster(v.addScaledVector(look, -3), look).intersectObjects(all, false)[0];
          return hit?.object.name === 'lamp' && Math.abs(hit.distance - 3) < 0.01;
        });
        expect(seen, `${body}, side ${side}`).toBe(true);
      }
    }
  });

  it('has no gap between its middle and its skirts, seen from below', () => {
    for (const body of bodies) {
      const all = solid(modelOf(body).body);
      const covered: boolean[] = [];
      for (let x = 0; x < 0.5; x += 0.01) covered.push(new THREE.Raycaster(new THREE.Vector3(x, -1, 0.001), new THREE.Vector3(0, 1, 0), 0, 1.1).intersectObjects(all, false).length > 0);
      const outermost = covered.lastIndexOf(true);
      expect(outermost, body).toBeGreaterThan(36);
      expect(covered.slice(0, outermost).indexOf(false), body).toBe(-1);
    }
  });

  it('has no face that is turned inside out, on either side', () => {
    for (const body of bodies) {
      const m = modelOf(body);
      for (const meshes of [m.body, ...m.wheels, ...m.calipers]) {
        expect(faces(meshes).filter((f) => f.t.getNormal(new THREE.Vector3()).dot(f.n) < 0).length, body).toBe(0);
      }
    }
  });

  it('stays within the number of triangles and meshes a car may have', () => {
    for (const body of bodies) {
      let [triangles, meshes] = [0, 0];
      new CarView(0, { ...ORIGINAL, body }).group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const g = o.geometry as THREE.BufferGeometry;
        triangles += (g.index ?? g.getAttribute('position')).count / 3;
        meshes++;
      });
      expect(triangles, body).toBeLessThan(25000);
      expect(meshes, body).toBeLessThan(45);
    }
  });
});

describe.each(skins)('the skin of %s', (name, skin) => {
  const { o } = skin;
  const along = (n: number) => Array.from({ length: n + 1 }, (_, i) => o.from + ((o.to - o.from) * i) / n);

  it('faces outward everywhere', () => {
    for (const z of along(60)) {
      for (let t = 0; t <= 1; t += 0.05) {
        const { n } = skin.top(z, t);
        expect(n.length()).toBeCloseTo(1);
        expect(n.y, `top at ${z.toFixed(2)}, ${t.toFixed(2)}`).toBeGreaterThan(0);
      }
      for (let u = 0; u <= 1; u += 0.1) {
        const { n } = skin.side(z, o.waistY(z) + (o.sillY(z) - o.waistY(z)) * u);
        expect(n.x, `side at ${z.toFixed(2)}, ${u.toFixed(1)}`).toBeGreaterThan(0.2);
      }
    }
  });

  it('is closed along the middle and the waist, where it has a crisp edge', () => {
    let sharp = 0;
    for (const z of along(60)) {
      expect(skin.top(z, 0).p.x).toBe(0);
      const [above, below] = [skin.top(z, 1), skin.side(z, o.waistY(z))];
      expect(above.p.distanceTo(below.p)).toBeLessThan(1e-6);
      if (above.n.angleTo(below.n) > 0.3) sharp++;
    }
    expect(sharp / 61).toBeGreaterThan(0.6);
  });

  it('leaves a round opening over each wheel, with room for the tire', () => {
    for (const a of o.arches) for (let v = 0.2; v < Math.PI - 0.2; v += 0.1) {
      const z = a.z + a.r * Math.cos(v);
      expect(skin.edge(z)).toBeCloseTo(Math.max(o.sillY(z), a.y + a.r * Math.sin(v)), 5);
    }
    // The body is hollow up to the height that the movement of the body relies on.
    const { fender, wheelX } = modelOf(name);
    for (const a of o.arches) for (const x of [wheelX - 0.055, wheelX, wheelX + 0.055]) for (const dz of [-0.06, 0, 0.06]) {
      const z = a.z + dz;
      expect(skin.top(z, skin.across(z, x)).p.y, `${x} ${z}`).toBeGreaterThan(fender - (Math.abs(dz) > 0 ? 0.012 : 0));
    }
  });

  it('keeps a steered front wheel inside its fender, however far the suspension gives way', () => {
    const c = takeFrame(createMatch(), 0).cars[0];
    const car = new CarView(0, { ...ORIGINAL, body: name });
    const tire = faces(modelOf(name).wheels[0]).filter((f) => f.finish === 'tire').flatMap((f) => [f.t.a, f.t.b, f.t.c]);
    const covered = o.arches.some((a) => a.z > 0);
    for (const steer of [-1, 0, 1]) for (let length = 0.13; length <= CAR.rayLength; length += 0.03) {
      const wheels = [length, length, length, length] as typeof c.wheels;
      for (let i = 0; i < 60; i++) car.update({ ...c, wheels, steer, grounded: true, vel: { x: 0, y: 0, z: 0 } }, 1 / 60, i / 60);
      car.group.updateMatrixWorld(true);
      const [pivot, body] = [car.group.children.find((g) => g.position.x > 0.3 && g.position.z > 0.3)!, car.group.children.find((g) => g.children.length > 5)!];
      const place = body.matrixWorld.clone().invert().multiply(pivot.matrixWorld);
      let out = 0;
      for (const v of tire) {
        const q = v.clone().applyMatrix4(place);
        // Only what is behind the skin counts. Below its edge, a wheel may stick out.
        if (q.z > o.to || q.y < skin.edge(q.z) + 0.012 || q.y > o.waistY(q.z)) continue;
        // An open wheel stands beside the body instead, and must not turn into it.
        const past = q.x - skin.side(q.z, q.y).p.x;
        out = Math.max(out, covered ? past : -past);
      }
      expect(out, `steer ${steer}, suspension ${length.toFixed(2)}`).toBeLessThan(0.001);
    }
  });

  const all = faces(modelOf(name).body);
  const parts = pieces(all);

  it('has no part that floats beside the car', () => {
    const near = (a: Face[], b: Face[]): boolean => {
      const [ba, bb] = [a, b].map((fs) => fs.reduce((box, f) => box.union(f.box), new THREE.Box3()).expandByScalar(0.006));
      if (!ba.intersectsBox(bb)) return false;
      const q = new THREE.Vector3();
      const reach = (from: Face[], to: Face[], box: THREE.Box3) => {
        const close = to.filter((f) => f.box.intersectsBox(box));
        return from.some((f) => [f.t.a, f.t.b, f.t.c, f.mid].some((v) => close.some((g) => g.box.distanceToPoint(v) < 0.006 && g.t.closestPointToPoint(v, q).distanceTo(v) < 0.006)));
      };
      return reach(a, b, ba) || reach(b, a, bb);
    };
    const joined = new Set([parts.reduce((a, b) => (b.length > a.length ? b : a))]);
    for (let grew = true; grew;) {
      grew = false;
      for (const p of parts) if (!joined.has(p) && [...joined].some((j) => near(p, j))) { joined.add(p); grew = true; }
    }
    const loose = parts.filter((p) => !joined.has(p)).map((p) => `${p[0].finish} at ${p[0].mid.toArray().map((v) => v.toFixed(3))}`);
    expect(loose).toEqual([]);
  }, 30000);

  it('has no light or window that is buried', () => {
    const cover = solid(modelOf(name).body, (f) => f !== 'glass');
    for (const p of parts.filter((x) => ['lamp', 'beam', 'neon', 'tail', 'glass'].includes(x[0].finish))) {
      const free = p.filter((f) => new THREE.Raycaster(f.mid.clone().addScaledVector(f.n, 0.0004), f.n, 0, 0.03).intersectObjects(cover, false).length === 0);
      expect(free.length / p.length, `${p[0].finish} at ${p[0].mid.toArray().map((v) => v.toFixed(3))}`).toBeGreaterThan(0.4);
    }
  }, 30000);
});

describe.each(bodies)('%s from outside', (body) => {
  const model = modelOf(body);

  it('shows no hole and no face from behind, from any side', () => {
    // Most materials are drawn from one side only. Where such a face is met from behind, a player looks through it.
    // Lights and glass lie on other faces, and only their edges can be met from behind.
    const all = [...model.body].filter(([finish]) => !['neon', 'glass', 'lamp', 'beam'].includes(finish))
      .flatMap(([finish, g]) => faces(new Map([[finish, g]])).map(({ t }) => ({ finish, t })));
    const [wide, high, gap] = [80, 45, 0.0171];
    const holes: string[] = [];
    for (const up of [-1.2, -0.5, -0.12, 0, 0.12, 0.5, 1.2]) for (let turn = 0; turn < 12; turn++) {
      const v = (turn / 12) * Math.PI * 2 + 0.05;
      const dir = new THREE.Vector3(Math.sin(v) * Math.cos(up), -Math.sin(up), Math.cos(v) * Math.cos(up));
      const across = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
      const over = dir.clone().cross(across);
      // How far away the first face is at each place in a picture from this side, and the first one that is drawn.
      const first = new Float64Array(wide * high).fill(Infinity);
      const drawn = new Float64Array(wide * high).fill(Infinity);
      const what: string[] = [];
      for (const { finish, t } of all) {
        const [p, q, r] = [t.a, t.b, t.c].map((c) => [c.dot(across) / gap + wide / 2, (c.dot(over) + 0.02) / gap + high / 2, c.dot(dir)]);
        const area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        if (Math.abs(area) < 1e-9) continue;
        const shows = finish === 'dark' || t.getNormal(new THREE.Vector3()).dot(dir) < 0;
        for (let x = Math.max(0, Math.ceil(Math.min(p[0], q[0], r[0]))); x <= Math.min(wide - 1, Math.max(p[0], q[0], r[0])); x++) {
          for (let y = Math.max(0, Math.ceil(Math.min(p[1], q[1], r[1]))); y <= Math.min(high - 1, Math.max(p[1], q[1], r[1])); y++) {
            const j = ((x - p[0]) * (r[1] - p[1]) - (y - p[1]) * (r[0] - p[0])) / area;
            const k = ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / area;
            if (j < -1e-6 || k < -1e-6 || j + k > 1 + 1e-6) continue;
            const far = p[2] + j * (q[2] - p[2]) + k * (r[2] - p[2]);
            const i = y * wide + x;
            if (far < first[i]) { first[i] = far; what[i] = finish; }
            if (shows) drawn[i] = Math.min(drawn[i], far);
          }
        }
      }
      // Thin panels are open at their edges, and parts meet in fine lines. Both are too little to see.
      const open = (i: number) => first[i] < Infinity && drawn[i] - first[i] > 0.012;
      first.forEach((far, i) => {
        if (![i, i + 1, i + wide, i + wide + 1].every(open)) return;
        const at = across.clone().multiplyScalar(((i % wide) - wide / 2) * gap).addScaledVector(over, (Math.floor(i / wide) - high / 2) * gap - 0.02).addScaledVector(dir, far);
        holes.push(`${what[i]} at ${at.toArray().map((c) => c.toFixed(3))}, looking along ${dir.toArray().map((c) => c.toFixed(2))}`);
      });
    }
    expect(holes).toEqual([]);
  });

  /** Draws the car the way the game does, and returns the body and the wheels in place. */
  const pose = (car: CarView) => {
    car.group.updateMatrixWorld(true);
    const body = car.group.children.find((g) => g.children.length > 5)!;
    const wheels = car.group.children.filter((g) => Math.abs(g.position.x) > 0.3);
    return { body, wheels };
  };
  // Places spread over the body, without the wells, which the tires may enter when the suspension gives way.
  const well = (v: THREE.Vector3) => SKINS[body].o.arches.some((a) => Math.abs(Math.hypot(v.z - a.z, v.y - a.y) - a.r) < 0.02);
  const spots = faces(model.body).flatMap((f) => [f.t.a, f.t.b, f.t.c, f.mid, f.t.a.clone().lerp(f.t.b, 0.5), f.t.b.clone().lerp(f.t.c, 0.5), f.t.c.clone().lerp(f.t.a, 0.5)])
    .filter((v) => v.y < -0.02 && Math.abs(v.x) > 0.2 && !well(v));

  const inTires = (car: CarView) => {
    const { body: shell, wheels } = pose(car);
    return wheels.flatMap((w) => {
      const into = w.matrixWorld.clone().invert().multiply(shell.matrixWorld);
      return spots.map((from) => ({ from, v: from.clone().applyMatrix4(into) })).filter(({ v }) => {
        const r = Math.hypot(v.y, v.z);
        return Math.abs(v.x) < 0.053 && r < CAR.wheelRadius - 0.004 && r > 0.125;
      }).map(({ from, v }) => `${from.toArray().map((x) => x.toFixed(3))} at ${v.toArray().map((x) => x.toFixed(3))} in the wheel`);
    });
  };

  it('has nothing that sticks into a tire while the car stands or steers', () => {
    const c = takeFrame(createMatch(), 0).cars[0];
    const car = new CarView(0, { ...ORIGINAL, body });
    for (const steer of [-1, 0, 1]) {
      for (let i = 0; i < 60; i++) car.update({ ...c, steer, grounded: true, wheels: [0.342, 0.342, 0.342, 0.342], vel: { x: 0, y: 0, z: 0 } }, 1 / 60, i / 60);
      expect(inTires(car), `steer ${steer}`).toEqual([]);
    }
  });

  it('has nothing that sticks into a tire when it brakes in a turn', () => {
    const m = playing();
    put(m, 0, v3(0, 0.36, -30), v3(0, 0, 1));
    const car = new CarView(0, { ...ORIGINAL, body });
    let tick = 0;
    const found: string[] = [];
    const watch = (every: number) => () => {
      if (tick++ % 2) return;
      car.update(takeFrame(m, 0).cars[0], 1 / 60, tick / 120);
      if (tick % every === 1) found.push(...inTires(car));
    };
    run(m, 1.2, { throttle: 1 }, watch(48));
    run(m, 0.8, { throttle: -1, steer: 1 }, watch(8));
    run(m, 0.8, { throttle: 1, steer: -1 }, watch(8));
    expect(found).toEqual([]);
  });

  it.each([1.2, 3, 5, 14])('stays above the floor after a fall from %s m', (height) => {
    const m = playing();
    put(m, 0, v3(0, height, 0), v3(0, 0, 1));
    const car = new CarView(0, { ...ORIGINAL, body });
    const low = faces(model.body).flatMap((f) => [f.t.a, f.t.b, f.t.c]).filter((v) => v.y < -0.09);
    let worst = 1;
    let tires = 1;
    let tick = 0;
    run(m, 2.5, {}, () => {
      if (tick++ % 2) return;
      const c = takeFrame(m, 0).cars[0];
      car.update(c, 1 / 60, tick / 120);
      if (!c.grounded) return;
      const { body: shell } = pose(car);
      tires = Math.min(tires, c.pos.y - Math.max(...c.wheels));
      for (const v of low) worst = Math.min(worst, v.clone().applyMatrix4(shell.matrixWorld).y);
    });
    // In the hardest falls the simulation itself presses the car into the floor for a moment, tires and all.
    expect(worst, `tires at ${tires.toFixed(3)}`).toBeGreaterThan(Math.min(0, tires));
  });
});

describe('curves', () => {
  it('pass through their points and never swing beyond them', () => {
    const c = curve([0, 1], [1, 2], [2, 2], [3, 0]);
    expect([0, 1, 2, 3].map(c)).toEqual([1, 2, 2, 0]);
    for (let z = -1; z < 4; z += 0.01) { expect(c(z)).toBeLessThanOrEqual(2 + 1e-9); expect(c(z)).toBeGreaterThanOrEqual(0); }
  });
});
