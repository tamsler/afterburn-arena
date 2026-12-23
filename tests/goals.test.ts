import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Goals } from '../src/render/goals/goals';
import { iceCrown, SNOW } from '../src/render/goals/icecrown';
import { neonGate } from '../src/render/goals/neongate';
import { stadiumGoal } from '../src/render/goals/stadium';
import { FIRES, sunGate } from '../src/render/goals/sungate';
import { cracks, insideMaterial, insideShape, LOOSE } from '../src/render/goals/inside';
import { KINDS, mouthEdge } from '../src/render/goals/parts';
import { danger, GoalReactions } from '../src/render/goals/reactions';
import { SHOW } from '../src/shows';
import { ARENA, BALL } from '../src/sim/constants';
import { FIELDS } from '../src/sim/arena';
import { v3 } from '../src/sim/math';

const { goalHalfWidth: GW, goalHeight: GH } = ARENA;
const L = FIELDS.standard.halfLength;
/** How far a point in goal space is from the nearest surface that cars and the ball touch. Outside it is negative. */
const room = ([x, y, z]: number[]) => FIELDS.standard.sample(x, y, L + z, { d: 0, nx: 0, ny: 0, nz: 0 }).d;

/** Points all over the surface of a shape. */
function points(g: THREE.BufferGeometry, fine = 6): number[][] {
  const p = (g.index ? g.toNonIndexed() : g).getAttribute('position');
  const out: number[][] = [];
  const at = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)];
  for (let i = 0; i < p.count; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    for (let u = 0; u <= fine; u++) for (let v = 0; v <= fine - u; v++) {
      const [s, t] = [u / fine, v / fine];
      out.push(a.map((n, k) => n * (1 - s - t) + b[k] * s + c[k] * t));
    }
  }
  return out;
}
const SOLID = { 'lit edge': mouthEdge(), 'neon gate': neonGate(), 'stadium goal': stadiumGoal(), 'sun gate': sunGate(), 'ice crown': iceCrown() };

describe('shape of the goals', () => {
  it('has a lit edge exactly around the opening the ball fits through', () => {
    const all = points(SOLID['lit edge']);
    const beside = all.filter(([, y]) => y < GH - 0.01);
    expect(Math.min(...beside.map(([x]) => Math.abs(x)))).toBeCloseTo(GW, 5);
    expect(Math.min(...all.filter(([x]) => Math.abs(x) < GW - 0.01).map(([, y]) => y))).toBeCloseTo(GH, 5);
    expect(Math.min(...all.map(([, y]) => y))).toBeCloseTo(0, 5);
    // The same edge in the physics: just inside of it the way is free, and just outside there is a wall.
    const before = (x: number, y: number) => room([x, y, -0.02]);
    for (const y of [1, 3, 5]) { expect(before(GW - 0.3, y)).toBeGreaterThan(0.25); expect(before(GW + 0.05, y)).toBeLessThan(0.05); }
    for (const x of [-7, 0, 7]) { expect(before(x, GH - 0.3)).toBeGreaterThan(0.25); expect(before(x, GH + 0.05)).toBeLessThan(0.05); }
  });

  it.each(Object.entries(SOLID))('keeps the %s out of the field and the opening', (_, shape) => {
    const inTheWay = points(shape).filter((p) => p[2] < 0 || room(p) > 0.002);
    expect(inTheWay.slice(0, 3)).toEqual([]);
  });

  it('has nothing solid behind the cloth where it billows', () => {
    const beside = [...points(SOLID['sun gate']), ...points(SOLID['stadium goal'])].filter(([x, y]) => Math.abs(x) < GW + 1.5 && y < GH + 1.5);
    expect(Math.max(...beside.map(([, , z]) => z))).toBeLessThan(LOOSE);
  });

  it('has an inside without slits, however it moves', () => {
    const g = insideShape();
    const p = g.getAttribute('position');
    const name = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4) + 0).join();
    // An edge that belongs to one triangle only is a border. There may be none but at the mouth and on the ground.
    const edges = new Map<string, number[][]>();
    const index = g.index!.array;
    for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
      const [a, b] = [index[t + k], index[t + ((k + 1) % 3)]];
      if (name(a) === name(b)) continue;
      const key = [name(a), name(b)].sort().join('|');
      edges.set(key, [...(edges.get(key) ?? []), [p.getY(a), p.getY(b), p.getZ(a), p.getZ(b)]]);
    }
    const mouth = Math.min(...Array.from({ length: p.count }, (_, i) => p.getZ(i)));
    const open = [...edges.values()].filter((e) => e.length === 1).map(([e]) => e)
      .filter(([ya, yb, za, zb]) => !(za < mouth + 1e-4 && zb < mouth + 1e-4) && Math.max(ya, yb) > 0.1);
    expect(open).toEqual([]);
    // What moves it must not depend on the pattern, which jumps at those edges.
    const vertex = insideMaterial({}, new GoalReactions(FIELDS.standard).uniforms, { value: 0 }).vertexShader;
    expect(vertex.match(/\buv\b/g)).toHaveLength(1);
  });

  it('has an inside where cars touch it', () => {
    const g = insideShape();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) expect(Math.abs(room([p.getX(i), p.getY(i), p.getZ(i)]))).toBeLessThan(0.002);
    // Between its corners a curve is made of flat pieces.
    expect(Math.max(...points(g).map((q) => Math.abs(room(q))))).toBeLessThan(0.03);
    // It reaches from the lit edge to the back wall, and closes the goal on all sides.
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect(min.toArray().map((n) => +n.toFixed(2))).toEqual([-GW, 0, 0.16]);
    expect(max.toArray().map((n) => +n.toFixed(2))).toEqual([GW, GH, ARENA.goalDepth]);
  });

  it('measures the pattern inside in meters, so that nothing is stretched', () => {
    const g = insideShape().toNonIndexed();
    const [p, uv] = [g.getAttribute('position'), g.getAttribute('uv')];
    const v = (i: number) => new THREE.Vector3().fromBufferAttribute(p as THREE.BufferAttribute, i);
    for (let i = 0; i < p.count; i++) {
      const j = i % 3 === 2 ? i - 2 : i + 1;
      const real = v(i).distanceTo(v(j));
      const drawn = Math.hypot(uv.getX(i) - uv.getX(j), uv.getY(i) - uv.getY(j));
      if (real > 0.05) expect(Math.abs(drawn / real - 1), `${v(i).toArray()} to ${v(j).toArray()}`).toBeLessThan(0.25);
    }
  });

  it.each(Object.entries(SOLID))('gives the %s a valid surface everywhere', (_, shape) => {
    for (const name of ['position', 'normal', 'color', 'aSurf', 'aKind']) {
      expect(shape.getAttribute(name).array.every(Number.isFinite), name).toBe(true);
    }
    const n = shape.getAttribute('normal');
    for (let i = 0; i < n.count; i++) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 3);
    expect(n.count / 3).toBeLessThan(8000);
  });

  it('leaves the banners room to wave without reaching into the field', () => {
    const g = SOLID['stadium goal'];
    const [p, kind] = [g.getAttribute('position'), g.getAttribute('aKind')];
    const banner = Array.from({ length: p.count }, (_, i) => i).filter((i) => kind.getX(i) === KINDS.cloth);
    expect(banner.length).toBeGreaterThan(100);
    expect(Math.min(...banner.map((i) => p.getZ(i)))).toBeGreaterThan(0.5 + 0.05);
  });

  it('lets the show of every goal reach all of its parts while it lasts', () => {
    for (const g of Object.values(SOLID)) {
      const kind = g.getAttribute('aKind');
      const waits = Array.from({ length: kind.count }, (_, i) => kind.getZ(i));
      expect(Math.min(...waits)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...waits)).toBeLessThan(SHOW / 2);
    }
    for (const { at: [x, y, z], wait } of SNOW) { expect(Math.abs(x)).toBeLessThan(14); expect(y).toBeGreaterThan(GH); expect(z).toBeGreaterThanOrEqual(0); expect(wait).toBeLessThan(SHOW / 2); }
  });

  it('has cracks in the ice that go on where the pattern repeats', () => {
    const size = 96;
    const data = [...cracks(size).image.data as Uint16Array].map((v) => THREE.DataUtils.fromHalfFloat(v));
    expect(Math.min(...data)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...data)).toBeLessThan(1);
    // A few places lie on a crack, and most do not.
    const on = data.filter((d) => d < 0.03).length / data.length;
    expect(on).toBeGreaterThan(0.03);
    expect(on).toBeLessThan(0.3);
    // Neighbors differ by no more than they are apart, also across the seam.
    const step = 8 / size + 0.01;
    for (let i = 0; i < size; i++) {
      expect(Math.abs(data[i * size] - data[i * size + size - 1])).toBeLessThan(step);
      expect(Math.abs(data[i] - data[(size - 1) * size + i])).toBeLessThan(step);
    }
  });

  it('burns its fires above the pylons', () => {
    for (const [x, y] of FIRES) {
      // The rim of the bowl stands a little above the root of the flame.
      const rim = Math.max(...points(SOLID['sun gate'], 1).filter((p) => Math.abs(p[0] - x) < 0.8).map((p) => p[1]));
      expect(rim - y).toBeGreaterThan(0.05);
      expect(rim - y).toBeLessThan(0.3);
    }
  });
});

describe('danger', () => {
  const ball = (x: number, z: number, vx: number, vz: number, y = BALL.radius) => ({ active: true, pos: v3(x, y, z), vel: v3(vx, 0, vz) }) as Parameters<typeof danger>[0];

  it('grows as a shot gets closer, at the goal it flies to', () => {
    const near = [10, 25, 35, 45, 50].map((z) => danger(ball(2, z, 0, 25), 1, FIELDS.standard));
    expect([...near].sort((a, b) => a - b)).toEqual(near);
    expect(near[0]).toBeLessThan(0.4);
    expect(near[4]).toBe(1);
    expect(danger(ball(2, 45, 0, 25), -1, FIELDS.standard)).toBe(0);
    expect(danger(ball(2, -45, 0, -25), -1, FIELDS.standard)).toBeCloseTo(near[3], 10);
  });

  it('is none for a ball that rests, flies away, misses or is out of play', () => {
    expect(danger(ball(0, 48, 0, 0), 1, FIELDS.standard)).toBe(0);
    expect(danger(ball(0, 48, 0, -20), 1, FIELDS.standard)).toBe(0);
    expect(danger(ball(20, 40, 5, 20), 1, FIELDS.standard)).toBe(0);
    expect(danger(ball(0, 45, 0, 25, 14), 1, FIELDS.standard)).toBe(0);
    expect(danger({ ...ball(0, 48, 0, 20), active: false }, 1, FIELDS.standard)).toBe(0);
  });
});

describe('reactions', () => {
  const blue = new THREE.Color(0, 0, 1);
  const away = { active: false, pos: v3(), vel: v3() } as Parameters<typeof danger>[0];
  const shot = { active: true, pos: v3(0, 1, 45), vel: v3(0, 0, 25) } as Parameters<typeof danger>[0];
  const copy = (r: GoalReactions) => structuredClone({ near: r.uniforms.uNear.value, run: r.uniforms.uRun.value, age: r.uniforms.uAge.value, turn: r.uniforms.uTurn.value });

  it('makes one goal livelier, and calms down when the danger is over', () => {
    const r = new GoalReactions(FIELDS.standard);
    for (let i = 0; i < 30; i++) r.update(1 / 60, shot);
    const { near, run } = copy(r);
    expect(near[1]).toBeGreaterThan(0.9);
    expect(near[0]).toBe(0);
    expect(run[1]).toBeGreaterThan(run[0] * 2);
    for (let i = 0; i < 180; i++) r.update(1 / 60, away);
    expect(copy(r).near[1]).toBeLessThan(0.01);
  });

  it('puts on the show at the goal where the ball went in, and ends it by itself', () => {
    const r = new GoalReactions(FIELDS.standard);
    r.score(v3(3, 2, -(L + 1)), blue);
    const u = r.uniforms;
    expect(u.uAge.value[0]).toBe(0);
    expect(u.uAge.value[1]).toBeGreaterThan(SHOW);
    expect(u.uShow.value[0]).toEqual(blue);
    // Goal space is turned round at that end.
    expect(u.uBlast.value[0].toArray()).toEqual([-3, 2, 1]);
    for (let i = 0; i < SHOW * 60 + 1; i++) r.update(1 / 60, away);
    expect(u.uAge.value[0]).toBeGreaterThan(SHOW);
  });

  it('runs on game time: a pause stops it, and slow motion slows it', () => {
    const r = new GoalReactions(FIELDS.standard);
    r.score(v3(0, 1, L + 1), blue);
    r.update(0.5, shot);
    const before = copy(r);
    for (let i = 0; i < 50; i++) r.update(0, shot);
    expect(copy(r)).toEqual(before);
    r.update(0.01, shot);
    expect(copy(r).age[1]).toBeCloseTo(0.51, 10);
  });

  it('is over at once when it is calmed', () => {
    const r = new GoalReactions(FIELDS.standard);
    r.score(v3(0, 1, L + 1), blue);
    for (let i = 0; i < 30; i++) r.update(1 / 60, shot);
    r.calm();
    expect(copy(r)).toMatchObject({ near: [0, 0] });
    expect(Math.min(...copy(r).age)).toBeGreaterThan(SHOW);
  });

  it('ignores explosions elsewhere in the field', () => {
    const r = new GoalReactions(FIELDS.standard);
    r.score(v3(0, 1, 5), blue);
    expect(Math.min(...copy(r).age)).toBeGreaterThan(SHOW);
  });
});

describe('what flies during the show', () => {
  it('starts at the goal where the ball went in, and only in arenas that have it', () => {
    const goals = new Goals({ uTime: { value: 0 }, uExcite: { value: 0 }, uFlash: { value: new THREE.Color() }, uCover: { value: 0 } }, FIELDS.standard);
    const kinds = { neon: [], daylight: [], dunes: ['sparks'], aurora: ['snow'] } as const;
    for (const [id, want] of Object.entries(kinds)) {
      goals.show(id as keyof typeof kinds);
      for (const end of [1, -1]) {
        const all = goals.loose(v3(2, 1, end * (L + 1)));
        expect([...new Set(all.map((l) => l.what))]).toEqual(want);
        for (const { at, wait } of all) {
          expect(at.z * end).toBeGreaterThanOrEqual(L);
          expect(at.z * end).toBeLessThan(L + 4);
          expect(at.y).toBeGreaterThan(GH);
          expect(wait).toBeLessThan(SHOW);
        }
      }
    }
  });
});
