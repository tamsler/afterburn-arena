import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCENTS, BLASTS, BODIES, botLook, LOOK_KEYS, ORIGINAL, PAINTS, TRAILS, type Look } from '../src/looks';
import type { ArenaView } from '../src/render/arena';
import { MAX_GLOWS } from '../src/render/arena';
import { EXPLODE } from '../src/render/blasts';
import { CarView } from '../src/render/car';
import { Effects } from '../src/render/effects';
import { TEAM_COLOR } from '../src/render/palette';
import { Particles } from '../src/render/particles';
import { Preview } from '../src/render/preview';
import { takeFrame } from '../src/replay/frame';
import { CHOICES, DEFAULTS, loadSettings, saveSettings } from '../src/settings';
import { createCar } from '../src/sim/car';
import { FIELDS } from '../src/sim/arena';
import { ARENA } from '../src/sim/constants';
import { qLook, v3 } from '../src/sim/math';
import { createMatch } from '../src/sim/match';
import type { SimEvent } from '../src/sim/types';

const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('saving a look', () => {
  const store = (saved: string | null) => {
    const kept = { value: saved };
    vi.stubGlobal('localStorage', { getItem: () => kept.value, setItem: (_: string, v: string) => { kept.value = v; } });
    return kept;
  };

  it('starts with the original', () => {
    store(null);
    expect(loadSettings()).toMatchObject(ORIGINAL);
    expect(DEFAULTS).toMatchObject({ body: 'vesper', paint: 'azure', accent: 'steel', trail: 'jet', blast: 'shockwave' });
  });

  it('remembers every option', () => {
    store(null);
    for (const key of LOOK_KEYS) for (const value of CHOICES[key]) {
      saveSettings({ ...DEFAULTS, [key]: value });
      expect(loadSettings()).toEqual({ ...DEFAULTS, [key]: value });
    }
  });

  it('replaces only what is damaged', () => {
    store(JSON.stringify({ body: 'quill', paint: 'orange', accent: 7, trail: 'helix', blast: 'toString', volume: 30 }));
    expect(loadSettings()).toEqual({ ...DEFAULTS, body: 'quill', trail: 'helix', volume: 30 });
  });
});

describe('teams', () => {
  it('keeps every paint and accent away from orange', () => {
    const hsl = (color: THREE.Color) => color.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    const orange = hsl(TEAM_COLOR[1]).h * 360;
    const apart = (hex: number) => {
      const { h, s, l } = hsl(new THREE.Color(hex));
      const d = Math.abs(h * 360 - orange);
      // A color without much color in it, or close to black or white, has no hue to speak of.
      return s * (1 - Math.abs(2 * l - 1)) < 0.12 ? 180 : Math.min(d, 360 - d);
    };
    for (const { name, color } of Object.values(PAINTS)) if (color !== null) expect(apart(color), name).toBeGreaterThan(110);
    for (const { name, wing, spokes } of Object.values(ACCENTS)) {
      expect(Math.min(apart(wing), apart(spokes)), name).toBeGreaterThan(35);
    }
  });

  /** The colors of everything that shines by itself: neon, lamps, flame, underglow and the point light. */
  const shining = (team: 0 | 1, look: Look) => {
    const found: string[] = [];
    new CarView(team, look).group.traverse((o) => {
      if (o instanceof THREE.PointLight) found.push(`light ${o.color.getHex()}`);
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.Material;
      if (m instanceof THREE.MeshBasicMaterial) found.push(`neon ${m.color.toArray().map((v) => v.toFixed(3))}`);
      if (m instanceof THREE.ShaderMaterial) found.push(`glow ${m.uniforms.uColor.value.getHex()}`);
    });
    return [...new Set(found)].sort();
  };

  it('lights every look in the team color, without changing that color', () => {
    const before = TEAM_COLOR.map((c) => c.getHex());
    for (const body of keys(BODIES)) {
      const usual = shining(0, { ...ORIGINAL, body });
      expect(usual).toContain(`light ${before[0]}`);
      expect(usual).toContain(`glow ${before[0]}`);
      expect(shining(1, { ...ORIGINAL, body })).not.toEqual(usual);
      // Neon is the team color, only brighter. Everything else that shines is white or red.
      for (const team of [0, 1] as const) for (const found of shining(team, { ...ORIGINAL, body })) {
        if (!found.startsWith('neon')) continue;
        const [r, g, b] = found.slice(5).split(',').map(Number);
        const t = TEAM_COLOR[team];
        const same = Math.hypot(r / t.r - b / t.b, g / t.g - b / t.b) < 0.1 * (b / t.b);
        const [white, red] = [Math.min(r, g) / b > 0.8 && r / b < 1.1, g / r < 0.1 && b / r < 0.1];
        expect(same || white || red, `${body}: ${found}`).toBe(true);
      }
      for (const paint of keys(PAINTS)) for (const accent of keys(ACCENTS)) {
        expect(shining(0, { ...ORIGINAL, paint, accent, body })).toEqual(usual);
      }
    }
    expect(TEAM_COLOR.map((c) => c.getHex())).toEqual(before);
  });

  it('gives bots the looks they always had', () => {
    expect([[0, 0], [1, 0], [2, 1], [3, 1]].map(([i, t]) => botLook(i, t as 0 | 1).body)).toEqual(['vesper', 'bruin', 'bruin', 'vesper']);
    expect(botLook(1, 0)).toEqual({ ...ORIGINAL, body: 'bruin' });
  });
});

describe('bodies', () => {
  it('keep the shapes that cars share when one car is taken away', () => {
    const gone: string[] = [];
    const cars = [new CarView(0, ORIGINAL), new CarView(1, ORIGINAL)];
    const shapes = (c: CarView) => { const s = new Set<THREE.BufferGeometry>(); c.group.traverse((o) => { if (o instanceof THREE.Mesh) s.add(o.geometry); }); return s; };
    const shared = [...shapes(cars[0])].filter((g) => shapes(cars[1]).has(g));
    expect(shared.length).toBeGreaterThan(4);
    for (const g of shared) g.addEventListener('dispose', () => gone.push(g.uuid));
    cars[0].dispose();
    expect(gone).toEqual([]);
  });
});

/** Effects without a graphics card. */
function stage(look: Partial<Look> = {}) {
  const match = createMatch({ teamSize: 2 });
  const looks = match.cars.map((c) => botLook(c.id, c.team));
  looks[0] = { ...ORIGINAL, ...look };
  const glows = {
    uGlowPos: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector4()) },
    uGlowColor: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Color()) },
    uShade: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },
  };
  const arena = { field: FIELDS.standard, glows, celebrate: vi.fn(), hit: vi.fn(), goals: { score: vi.fn(), calm: vi.fn(), loose: () => [] } } as unknown as ArenaView;
  const cars = match.cars.map((c, i) => new CarView(c.team, looks[i]));
  const effects = new Effects(cars, match.cars.map((c) => c.team), looks, arena, 3000, { marks: 500, dust: 200, clods: 300, rate: 1 });
  const at = (time: number) => takeFrame(match, time);
  const run = (from: number, to: number) => { for (let t = from; t < to; t += 1 / 60) effects.update(at(t), 1 / 60, new THREE.Vector3(), new THREE.Color()); };
  /** One frame with the drawn cars where the simulated ones are. */
  const draw = (time: number, camera: THREE.Vector3) => {
    const frame = at(time);
    frame.cars.forEach((c, i) => { cars[i].update(c, 1 / 60, time); cars[i].group.updateMatrixWorld(true); });
    effects.update(frame, 1 / 60, camera, new THREE.Color());
  };
  return { match, cars, effects, at, run, draw };
}
const goal = (scorer: number | null, team: 0 | 1 = 0, ownGoal = false): SimEvent =>
  ({ type: 'goal', pos: v3(0, 1, team ? -52 : 52), info: { team, scorer, ownGoal, speed: 30 } });

describe('goal explosions', () => {
  it('uses the look of whoever scored', () => {
    const played = (e: SimEvent, celebrant?: number) => {
      const calls: string[] = [];
      for (const b of keys(BLASTS)) vi.spyOn(EXPLODE, b).mockImplementation((_k, _p, color) => { calls.push(`${b} ${TEAM_COLOR.findIndex((c) => c.equals(color))}`); });
      const s = stage({ blast: 'vortex' });
      s.effects.event(e, s.at(1), celebrant);
      vi.restoreAllMocks();
      return calls;
    };
    expect(played(goal(0))).toEqual(['vortex 0']);
    expect(played(goal(1))).toEqual(['shockwave 0']);
    expect(played(goal(2, 1))).toEqual(['shockwave 1']);
    expect(played(goal(null, 1, true))).toEqual(['shockwave 1']);
    // Free play names the player for both ends.
    expect(played(goal(null, 1, true), 0)).toEqual(['vortex 1']);
  });

  it.each(keys(BLASTS))('%s stays within the particles low quality has to spare, and most of it is seen early', (blast) => {
    const emit = vi.spyOn(Particles.prototype, 'emit');
    const s = stage({ blast });
    s.run(0.9, 1);
    emit.mockClear();
    s.effects.event(goal(0), s.at(1));
    // Everything here is in the first second, apart from the confetti that all goals share.
    const confetti = () => emit.mock.calls.filter(([, y, , , , , o]) => y >= 14 && o.size === 0.09 && o.life === 3.4).length;
    s.run(1, 2);
    const early = emit.mock.calls.length - confetti();
    s.run(2, 4);
    const all = emit.mock.calls.length - confetti();
    expect(all).toBeLessThan(720);
    expect(all).toBeGreaterThan(400);
    expect(early / all).toBeGreaterThan(0.8);
  });

  it('adds a few sparks from the fires of a goal, once the explosion is mostly over', () => {
    const emit = vi.spyOn(Particles.prototype, 'emit');
    const count = (fires: boolean) => {
      const s = stage({ blast: 'geyser' });
      const { goals } = (s.effects as unknown as { arena: { goals: { loose(): unknown[]; score: unknown } } }).arena;
      goals.loose = () => (fires ? [11, -11].flatMap((x) => [0.9, 1.7].map((wait) => ({ what: 'sparks', at: { x, y: 11, z: 52 }, wait }))) : []);
      s.run(0.9, 1);
      emit.mockClear();
      s.effects.event(goal(0), s.at(1));
      expect(goals.score).toHaveBeenCalledOnce();
      s.run(1, 1.8);
      const early = emit.mock.calls.length;
      s.run(1.8, 4);
      return { early, all: emit.mock.calls.length };
    };
    const [without, sparks] = [count(false), count(true)];
    expect(sparks.early - without.early).toBeLessThan(10);
    expect(sparks.all - without.all).toBeGreaterThan(100);
    expect(sparks.all - without.all).toBeLessThan(180);
  });

  const throwing = (what: 'sparks' | 'snow') => {
    const emit = vi.spyOn(Particles.prototype, 'emit');
    const s = stage({ blast: 'geyser' });
    const { goals } = (s.effects as unknown as { arena: { goals: { loose(): unknown[] } } }).arena;
    goals.loose = () => [{ what, at: { x: 77, y: 10, z: 52 }, wait: 0.5 }];
    s.run(0.9, 1);
    emit.mockClear();
    s.effects.event(goal(0), s.at(1));
    /** Height of each speck of the show at the start and at the end of its life, as the shader works it out. */
    const flights = () => emit.mock.calls.filter(([x]) => x > 60).map(([, y, , , vy, , o]) => {
      const [k, g] = [o.drag ?? 0, o.gravity ?? 0];
      return { from: y, to: y + (vy * (1 - Math.exp(-k * o.life))) / k - 0.5 * g * o.life ** 2 };
    });
    return { s, flights };
  };
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

  it('lets the snow of a goal fall, and keeps its sparks below the roof', () => {
    const snow = throwing('snow');
    snow.s.run(1, 2);
    expect(mean(snow.flights().map((f) => f.to - f.from))).toBeLessThan(-1);
    const sparks = throwing('sparks');
    sparks.s.run(1, 2);
    expect(mean(sparks.flights().map((f) => f.to - f.from))).toBeGreaterThan(1);
    expect(sparks.flights().filter((f) => f.to > ARENA.height).length / sparks.flights().length).toBeLessThan(0.1);
  });

  it('drops the sparks or snow still to come when the arena changes, but not the explosion', () => {
    const { s, flights } = throwing('snow');
    const all = vi.mocked(Particles.prototype.emit).mock.calls;
    s.effects.sweep();
    const before = all.length;
    s.run(1, 2);
    expect(flights()).toEqual([]);
    expect(all.length).toBeGreaterThan(before + 50);
  });

  it('holds later stages back while paused, and drops them when the screen is cleared', () => {
    const emit = vi.spyOn(Particles.prototype, 'emit');
    const s = stage({ blast: 'geyser' });
    s.run(0.9, 1);
    s.effects.event(goal(0), s.at(1));
    s.run(1, 1.2);
    const before = emit.mock.calls.length;
    expect(before).toBeGreaterThan(100);
    for (let i = 0; i < 50; i++) s.effects.update(s.at(1.2), 0, new THREE.Vector3(), new THREE.Color());
    expect(emit.mock.calls.length - before).toBeLessThan(31); // at most the stage that was due
    s.effects.clear();
    emit.mockClear();
    s.run(1.2, 3);
    expect(emit).not.toHaveBeenCalled();
  });
});

describe('effects in live play', () => {
  it('keeps what a goal or a demolition sets off, though the picture is a little older than the event', () => {
    const s = stage();
    const count = () => {
      const { waves, flashes, chunks } = s.effects as unknown as Record<string, unknown[]>;
      return [waves.length, flashes.length, chunks.length];
    };
    s.run(0.9, 1);
    s.effects.event(goal(0), s.at(1));
    s.effects.event({ type: 'demo', car: 2, by: 0, pos: v3(), vel: v3() }, s.at(1));
    const born = count();
    expect(Math.min(...born)).toBeGreaterThan(0);
    s.effects.update(s.at(1 - 1 / 200), 1 / 60, new THREE.Vector3(), new THREE.Color());
    expect(count()).toEqual(born);
    s.run(1, 5);
    expect(count()).toEqual([0, 0, 0]);
  });
});

describe('effects of a leaning car', () => {
  it('start at the exhausts in the body, and at the wheels on a wall', () => {
    const s = stage();
    const c = s.match.cars[0];
    Object.assign(c, { vel: v3(9, 0, 9), boosting: true, sliding: true });
    s.draw(1, new THREE.Vector3(3, 4, 0));
    const emit = vi.spyOn(Particles.prototype, 'emit');
    const { group, body, nozzles } = s.cars[0];
    // Slides only smoke on the glass walls. On the floor they throw up soil instead.
    c.rot = qLook(v3(0, 1, 0), v3(1, 0, 0));
    c.groundNormal = v3(1, 0, 0);
    s.draw(1, new THREE.Vector3(3, 4, 0));
    emit.mockClear();
    body.position.y = 0.05;
    body.rotation.set(0.1, 0, 0.17);
    group.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) s.effects.update(s.at(1 + i / 60), 1 / 60, new THREE.Vector3(3, 4, 0), new THREE.Color());
    const own = emit.mock.calls.map(([x, y, z]) => new THREE.Vector3(x, y, z)).filter((p) => p.distanceTo(group.position) < 1.5);
    const near = (at: THREE.Vector3, on: THREE.Object3D) => own.filter((p) => p.distanceTo(at.clone().applyMatrix4(on.matrixWorld)) < 0.001).length;
    for (const n of nozzles) expect(near(n, body)).toBeGreaterThan(0);
    for (const x of [-0.36, 0.36]) expect(near(new THREE.Vector3(x, -0.24, -0.42), group)).toBeGreaterThan(0);
  });
});

describe('boost trails', () => {
  /** Everything drawn for the player's boost: ribbon segments, their longest step, rings and particles. */
  const drive = (s: ReturnType<typeof stage>, from: number, frames: number) => {
    const emit = vi.spyOn(Particles.prototype, 'emit');
    const c = s.match.cars[0];
    c.vel = v3(0, 0, 23);
    c.boosting = true;
    let rings = 0;
    let longest = 0;
    const ribbons = (s.effects as unknown as { boostTrails: { points: { p: THREE.Vector3; gap: boolean }[] }[][] }).boostTrails[0];
    for (let i = from; i < from + frames; i++) {
      c.pos.z = -40 + i * (23 / 60);
      s.draw(i / 60, new THREE.Vector3(3, 4, c.pos.z - 3));
      for (const { points } of ribbons) points.forEach((p, k) => { if (k && !p.gap) longest = Math.max(longest, p.p.distanceTo(points[k - 1].p)); });
      rings = Math.max(rings, (s.effects as unknown as { waves: unknown[] }).waves.length);
    }
    const wide = Math.max(...ribbons[0].points.map((p) => p.p.y)) - Math.min(...ribbons[0].points.map((p) => p.p.y));
    const particles = emit.mock.calls.length;
    emit.mockRestore();
    return { points: ribbons[0].points.length, longest, wide, rings, particles };
  };

  it('draws each style in its own way', () => {
    const [jet, helix, sparks, pulse] = keys(TRAILS).map((trail) => drive(stage({ trail }), 0, 60));
    for (const t of [jet, helix, sparks, pulse]) { expect(t.points).toBeGreaterThan(15); expect(t.longest).toBeLessThan(0.6); }
    expect(helix.wide).toBeGreaterThan(0.4);
    expect(jet.wide).toBeLessThan(0.05);
    expect(sparks.particles).toBeGreaterThan(jet.particles * 2);
    expect([jet.rings, helix.rings, sparks.rings]).toEqual([0, 0, 0]);
    expect(pulse.rings).toBeGreaterThan(1);
  });

  it('leaves no streak when the style changes back and forth on the move', () => {
    const s = stage({ trail: 'helix' });
    const looks = (s.effects as unknown as { looks: Look[] }).looks;
    let at = 0;
    for (const trail of ['helix', 'jet', 'pulse', 'helix', 'sparks', 'helix'] as const) {
      looks[0] = { ...looks[0], trail };
      expect(drive(s, at, 30).longest, trail).toBeLessThan(0.8);
      at += 30;
    }
  });

  it.each(keys(TRAILS))('%s can start, stop and be cleared at any moment', (trail) => {
    const s = stage({ trail });
    const c = s.match.cars[0];
    c.vel = v3(0, 0, 23);
    for (let i = 0; i < 240; i++) {
      c.boosting = i % 50 < 40;
      c.demolished = i > 200;
      c.pos.z = -40 + i * (23 / 60);
      s.draw(i / 60, new THREE.Vector3(0, 2, c.pos.z - 3));
      if (i === 100) s.effects.clear();
    }
    s.effects.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
      expect(o.position.toArray().every(Number.isFinite)).toBe(true);
      expect((o.geometry.getAttribute('position').array as Float32Array).every(Number.isFinite)).toBe(true);
    });
  });
});

describe('preview', () => {
  const behind = takeFrame(createMatch({ teamSize: 2 }), 0);
  const play = (p: Preview, seconds: number) => {
    const car = createCar(0, 0);
    const steps = [];
    for (let t = 0; t < seconds; t += 1 / 60) steps.push(p.update(1 / 60, t, car, behind));
    return steps;
  };

  it('shows only the player\'s car, and no ball', () => {
    for (const key of ['body', 'trail', 'blast']) {
      const p = new Preview();
      p.focus(key);
      const { frame } = play(p, 1).pop()!;
      expect(frame.cars.map((c) => c.demolished)).toEqual([false, true, true, true]);
      expect(frame.cars[0].boosting).toBe(key === 'trail');
      expect(frame.ball.active).toBe(false);
    }
  });

  it('does not follow a mouse that only passes by', () => {
    const p = new Preview();
    play(p, 0.5);
    p.focus('blast');
    const seen = play(p, 0.15);
    p.focus(undefined);
    seen.push(...play(p, 1));
    expect(seen.some((s) => s.goal || s.cut)).toBe(false);
    expect(p.shot).toBe('car');
  });

  it('sets off one explosion on arrival and one for each change', () => {
    const p = new Preview();
    p.focus('blast');
    expect(play(p, 6).filter((s) => s.goal)).toHaveLength(1);
    p.changed('blast');
    const again = play(p, 6);
    expect(again[0].cut).toBe(true);
    expect(again.filter((s) => s.goal)).toHaveLength(1);
    // Stepping quickly shows only the last.
    for (let i = 0; i < 5; i++) { p.changed('blast'); play(p, 0.1); }
    expect(play(p, 3).filter((s) => s.goal)).toHaveLength(1);
  });
});
