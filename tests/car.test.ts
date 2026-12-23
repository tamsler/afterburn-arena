import { describe, expect, it } from 'vitest';
import { forwardOf, placeCar, upOf } from '../src/sim/car';
import { BALL, BOOST, CAR, MATCH, TICK_RATE } from '../src/sim/constants';
import { dot, len, v3 } from '../src/sim/math';
import { FIELDS, surface } from '../src/sim/arena';
import { playing, put, run } from './helpers';

const onFloor = (x = 0, z = -20) => { const m = playing(); placeCar(m.cars[0], x, z, 0, 33); return m; };

describe('ground driving', () => {
  it('sits still at rest', () => {
    const m = onFloor();
    const y = m.cars[0].pos.y;
    run(m, 2);
    expect(m.cars[0].pos.y).toBeCloseTo(y, 2);
    expect(len(m.cars[0].vel)).toBeLessThan(0.02);
    expect(m.cars[0].grounded).toBe(true);
  });

  it('reaches cruising speed on throttle and more with boost', () => {
    const m = onFloor(0, -45);
    run(m, 3.5, { throttle: 1 });
    expect(len(m.cars[0].vel)).toBeGreaterThan(12);
    expect(len(m.cars[0].vel)).toBeLessThan(CAR.cruiseSpeed + 0.3);
    const b = onFloor(0, -45);
    b.cars[0].boost = 100;
    run(b, 2.4, { throttle: 1, boost: true });
    expect(len(b.cars[0].vel)).toBeGreaterThan(21);
    expect(len(b.cars[0].vel)).toBeLessThanOrEqual(CAR.maxSpeed + 0.1);
  });

  it('brakes, then reverses', () => {
    const m = onFloor();
    run(m, 1.5, { throttle: 1 });
    run(m, 1.2, { throttle: -1 });
    expect(m.cars[0].vel.z).toBeLessThan(-3);
  });

  it('turns wider at speed, and to the right for positive steer', () => {
    const radius = (speed: number) => {
      const m = onFloor();
      m.cars[0].vel = v3(0, 0, speed);
      run(m, 0.3, { throttle: 0.4, steer: 1 });
      const v = m.cars[0].vel;
      expect(v.x).toBeLessThan(0); // right is -X when facing +Z
      return len(v) / Math.abs(m.cars[0].spin.y);
    };
    expect(radius(14)).toBeGreaterThan(radius(5) * 1.8);
  });

  it('powerslide turns the heading faster and slides', () => {
    const go = (slide: boolean) => {
      const m = onFloor();
      m.cars[0].vel = v3(0, 0, 14);
      run(m, 0.5, { throttle: 1, steer: 1, slide });
      const f = forwardOf(m.cars[0]);
      const v = m.cars[0].vel;
      const slip = Math.acos(dot(f, v) / len(v));
      return { turned: Math.acos(f.z), slip };
    };
    const normal = go(false);
    const slid = go(true);
    expect(slid.turned).toBeGreaterThan(normal.turned * 1.2);
    expect(slid.slip).toBeGreaterThan(normal.slip * 3);
  });
});

describe('walls and ceiling', () => {
  it('drives up the side wall at cruising speed', () => {
    const m = playing();
    put(m, 0, v3(20, CAR.rayLength - 0.02, -10), v3(1, 0, 0), v3(0, 1, 0), v3(14, 0, 0));
    let top = 0;
    run(m, 3, { throttle: 1 }, () => { top = Math.max(top, m.cars[0].pos.y); return m.cars[0].pos.y > 10; });
    expect(top).toBeGreaterThan(10);
    expect(m.cars[0].grounded).toBe(true);
    expect(upOf(m.cars[0]).x).toBeLessThan(-0.95);
  });

  it('drives across the ceiling with speed, and falls when it stops', () => {
    const m = playing();
    put(m, 0, v3(0, 20 - 0.3, -10), v3(1, 0, 0), v3(0, -1, 0), v3(16, 0, 0));
    run(m, 1, { throttle: 1 });
    expect(m.cars[0].grounded).toBe(true);
    expect(m.cars[0].pos.y).toBeGreaterThan(19);
    run(m, 1.8, (t) => ({ throttle: len(m.cars[0].vel) > 0.5 && t < 0.6 ? -1 : 0 }));
    expect(m.cars[0].pos.y).toBeLessThan(18.5);
    expect(m.cars[0].grounded).toBe(false);
  });

  /** On the side wall at a height of 9, driving level along it. */
  const alongWall = (speed: number) => {
    const m = playing();
    put(m, 0, v3(FIELDS.standard.halfWidth - 0.29, 9, -35), v3(0, 0, 1), v3(-1, 0, 0), v3(0, 0, speed));
    m.cars[0].boost = 100;
    return m;
  };

  it.each([9, 14, 20])('keeps its height along a wall at %d m/s', (speed) => {
    const m = alongWall(speed);
    run(m, 3, { throttle: 1 }, () => { expect(m.cars[0].wheelContacts).toBe(4); });
    expect(m.cars[0].pos.y).toBeCloseTo(9, 1);
  });

  it('slips down a wall in a powerslide', () => {
    const m = alongWall(14);
    run(m, 1.5, { throttle: 1, slide: true });
    expect(m.cars[0].pos.y).toBeLessThan(8);
  });

  it('sinks faster and faster on a wall as it slows, then falls', () => {
    const m = alongWall(14);
    const c = m.cars[0];
    run(m, 1, {});
    expect(c.pos.y).toBeGreaterThan(8.9);
    run(m, 1, {});
    expect(c.grounded).toBe(true);
    expect(c.pos.y).toBeLessThan(8.9);
    run(m, 1, {});
    expect(c.grounded).toBe(false);
    expect(c.pos.y).toBeLessThan(7);
  });

  it.each([45, 60, 90])('holds on from the floor over the wall to the ceiling at full boost, at %d degrees to the wall', (degrees) => {
    const a = (degrees * Math.PI) / 180;
    const m = playing();
    const c = m.cars[0];
    put(m, 0, v3(FIELDS.standard.halfWidth - 10, 0.29, -30), v3(Math.sin(a), 0, Math.cos(a)), v3(0, 1, 0), v3(Math.sin(a) * 23, 0, Math.cos(a) * 23));
    let onCeiling = false;
    run(m, 3, () => { c.boost = 100; return { throttle: 1, boost: true }; }, () => {
      expect(c.wheelContacts).toBeGreaterThan(2);
      onCeiling ||= c.groundNormal.y < -0.99;
      return Math.abs(c.pos.z) > 35;
    });
    expect(onCeiling).toBe(true);
  });

  it('keeps the second jump after falling off the ceiling', () => {
    const m = playing();
    put(m, 0, v3(0, 20 - 0.3, -10), v3(1, 0, 0), v3(0, -1, 0));
    run(m, 1.6);
    expect(m.cars[0].grounded).toBe(false);
    expect(m.cars[0].hasSecond).toBe(true);
    const ev = run(m, 0.1, { jump: true, pitch: -1 });
    expect(ev.some((e) => e.type === 'dodge')).toBe(true);
  });

  it('jumps away from a wall', () => {
    const m = playing();
    put(m, 0, v3(40 - 0.3, 9, -10), v3(0, 0, 1), v3(-1, 0, 0), v3(0, 0, 14));
    run(m, 0.05, { throttle: 1 });
    run(m, 0.3, { jump: true });
    expect(m.cars[0].vel.x).toBeLessThan(-3);
  });

  it('never leaves the arena when thrown around at full speed', () => {
    const m = playing();
    const s = surface();
    let seed = 1;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    m.ball.active = false;
    for (let k = 0; k < 60; k++) {
      m.cars[0].boost = 100;
      m.cars[0].vel = v3((r() - 0.5) * 40, (r() - 0.5) * 30, (r() - 0.5) * 40);
      m.cars[0].spin = v3((r() - 0.5) * 10, (r() - 0.5) * 10, (r() - 0.5) * 10);
      const c = { throttle: 1, steer: r() * 2 - 1, pitch: r() * 2 - 1, roll: r() * 2 - 1, boost: true, jump: r() > 0.5 };
      run(m, 1.5, c, () => {
        const p = m.cars[0].pos;
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        expect(FIELDS.standard.sample(p.x, p.y, p.z, s).d).toBeGreaterThan(-0.05);
      });
    }
  });
});

describe('jumps and dodges', () => {
  const peak = (hold: number, second?: number) => {
    const m = onFloor();
    let top = 0;
    run(m, 2.5, (t) => ({ jump: t < hold || (second !== undefined && t > second && t < second + 0.05) }), () => {
      top = Math.max(top, m.cars[0].pos.y);
    });
    return top;
  };

  it('goes higher when held, and higher still with a second jump', () => {
    expect(peak(0.02)).toBeGreaterThan(0.8);
    expect(peak(0.2)).toBeGreaterThan(peak(0.02) + 0.5);
    expect(peak(0.2, 0.4)).toBeGreaterThan(peak(0.2) + 0.5);
  });

  it('ignores a second press after the window, and allows only one', () => {
    const m = onFloor();
    run(m, 0.2, { jump: true });
    m.cars[0].pos.y = 12;
    run(m, CAR.secondJumpWindow);
    expect(run(m, 0.05, { jump: true }).filter((e) => e.type === 'jump')).toHaveLength(0);

    const n = onFloor();
    run(n, 0.1, { jump: true });
    run(n, 0.05);
    expect(run(n, 0.05, { jump: true }).filter((e) => e.type === 'jump')).toHaveLength(1);
    run(n, 0.05);
    expect(run(n, 0.05, { jump: true }).filter((e) => e.type === 'jump')).toHaveLength(0);
  });

  it('jumps once per press however long it is held', () => {
    const m = onFloor();
    const ev = run(m, 1, { jump: true });
    expect(ev.filter((e) => e.type === 'jump')).toHaveLength(1);
  });

  it.each([
    ['forward', { pitch: -1 }, 0, 1], ['backward', { pitch: 1 }, 0, -1],
    ['right', { yaw: 1 }, -1, 0], ['left', { yaw: -1 }, 1, 0], ['diagonal', { pitch: -1, yaw: 1 }, -0.7, 0.7],
  ] as const)('dodges %s, flips once and lands on its wheels', (_n, stick, x, z) => {
    const m = onFloor(0, 0);
    run(m, 0.12, { jump: true });
    run(m, 0.05);
    let minUp = 1;
    const ev = run(m, 0.1, { jump: true, ...stick });
    expect(ev.some((e) => e.type === 'dodge')).toBe(true);
    const v = m.cars[0].vel;
    expect(v.x).toBeCloseTo(x * CAR.dodgeSpeed, 0);
    expect(v.z).toBeCloseTo(z * CAR.dodgeSpeed, 0);
    run(m, 1.6, {}, () => { minUp = Math.min(minUp, upOf(m.cars[0]).y); });
    expect(minUp).toBeLessThan(-0.8);
    expect(upOf(m.cars[0]).y).toBeGreaterThan(0.95);
    expect(m.cars[0].grounded).toBe(true);
  });

  // On a keyboard W is throttle and nose-down at once, so the keys of a flip stay held after it.
  const flips = {
    forward: { throttle: 1, pitch: -1, throttlePitch: -1 }, 'stick forward': { throttle: 1, pitch: -1 }, backward: { throttle: -1, pitch: 1 },
    right: { steer: 1, yaw: 1 }, left: { steer: -1, yaw: -1 }, roll: { roll: 1 },
    'forward right': { throttle: 1, pitch: -1, throttlePitch: -1, steer: 1, yaw: 1 },
    'backward left': { throttle: -1, pitch: 1, steer: -1, yaw: -1 },
    'boosted forward': { throttle: 1, pitch: -1, throttlePitch: -1, boost: true },
    'forward and roll': { throttle: 1, pitch: -1, throttlePitch: -1, roll: 1 },
  };

  it.each(Object.entries(flips))('lands a %s flip flat on its wheels at any speed and timing', (_n, keys) => {
    let flipped = 0;
    for (const speed of [0, 8, 14, 22]) for (const hold of [0.05, 0.2]) for (const gap of [0.05, 0.2, 0.4, 0.6, 0.65, 0.8, 1, 1.05, 1.1]) for (const keep of [true, false]) {
      // Rolling all the way down, the car touches the floor before a flip this late.
      if (gap > 1 && 'roll' in keys) continue;
      const m = onFloor(0, -22);
      m.ball.active = false;
      m.cars[0].boost = 100;
      const c = m.cars[0];
      c.vel = v3(0, 0, speed);
      const at = hold + gap;
      let dodged = false;
      let touched = 0;
      const label = `speed ${speed}, hold ${hold}, gap ${gap}, keys ${keep ? 'held' : 'released'}`;
      run(m, 3, (t) => ({ ...(keep || t < at + 0.1 ? keys : {}), jump: t < hold || (t >= at && t < at + 0.08) }), (ev) => {
        dodged ||= ev.some((e) => e.type === 'dodge');
        if (!dodged) return;
        expect(c.bodyContact, label).toBe(0);
        if (c.grounded || touched) touched++;
        if (touched) expect(upOf(c).y, label).toBeGreaterThan(0.99);
        return touched > 40;
      });
      if (dodged) { flipped++; expect(touched, label).toBeGreaterThan(40); }
    }
    // Some late presses come after the car has landed and are plain jumps.
    expect(flipped).toBeGreaterThan(60);
  });

  it('stays level in a jump with W still held from driving', () => {
    // The other way round is for a player who has inverted pitch. A key eases in, so one pressed just before the jump is still growing as the car leaves the floor.
    for (const speed of [0, 8, 14, 22]) for (const hold of [0.05, 0.2]) for (const from of [0, -0.05, -1]) for (const way of [-1, 1]) {
      const m = onFloor(0, -30);
      const c = m.cars[0];
      m.ball.active = false;
      c.vel = v3(0, 0, speed);
      const w = (t: number) => ({ throttle: 1, throttlePitch: way, pitch: way * Math.min(1, 0.5 + (t - from) * 6) });
      if (from < 0) run(m, 0.05, (t) => w(t - 0.05));
      let left = false;
      let landed = false;
      const label = `speed ${speed}, hold ${hold}, W since ${from}, pitch ${way}`;
      run(m, 2.5, (t) => ({ ...(t >= from ? w(t) : {}), jump: t < hold }), () => {
        left ||= !c.grounded;
        expect(upOf(c).y, label).toBeGreaterThan(0.99);
        expect(c.bodyContact, label).toBe(0);
        landed = left && c.grounded;
        return landed;
      });
      expect(landed, label).toBe(true);
    }
  });

  it('tips the nose down once W is let go and pressed again, or first pressed in the air', () => {
    const nose = (w: (t: number) => boolean) => {
      const m = onFloor();
      const press = (on: boolean) => ({ throttle: 1, pitch: on ? -1 : 0, throttlePitch: on ? -1 : 0 });
      run(m, 0.1, press(w(-1)));
      run(m, 0.7, (t) => ({ jump: t < 0.2, ...press(w(t)) }));
      return forwardOf(m.cars[0]).y;
    };
    expect(nose(() => true)).toBeGreaterThan(-0.05);
    expect(nose((t) => t < 0.3 || t > 0.35)).toBeLessThan(-0.3);
    expect(nose((t) => t > 0.3)).toBeLessThan(-0.3);
  });

  it('obeys a stick or a separate key at once, however far it was pushed at takeoff', () => {
    for (const floor of [{ throttle: 1, pitch: -0.2 }, { throttle: 1, pitch: -1 }, { throttle: 0, pitch: -1 }]) {
      const m = onFloor();
      run(m, 0.1, floor);
      run(m, 0.7, (t) => ({ ...floor, jump: t < 0.2, pitch: t < 0.2 ? floor.pitch : -1 }));
      expect(forwardOf(m.cars[0]).y, JSON.stringify(floor)).toBeLessThan(-0.3);
    }
  });

  it('lets a pitch key of its own work while the throttle key is held, and then stays level again', () => {
    for (const way of [-1, 1]) {
      const m = onFloor();
      const c = m.cars[0];
      put(m, 0, v3(0, 0.3, -20), v3(0, 0, 1));
      const drive = { throttle: 1, throttlePitch: way, pitch: way };
      const pitched = { ...drive, pitch: -way };
      // Held from the floor, or pressed in the air.
      run(m, 0.1, drive);
      run(m, 0.1, pitched);
      run(m, 0.5, (t) => ({ ...pitched, jump: t < 0.2 }));
      expect(forwardOf(c).y * -way, `throttle pitches ${way}`).toBeGreaterThan(0.2);
      c.pos.y = 14;
      c.vel.y = 0;
      run(m, 1.2, drive);
      expect(c.grounded).toBe(false);
      expect(len(c.spin), `throttle pitches ${way}`).toBeLessThan(0.3);
    }
  });

  it('ignores a stick still held forward when a roll takes over after a flip', () => {
    const m = onFloor();
    put(m, 0, v3(0, 14, 0), v3(0, 0, 1));
    run(m, 0.05);
    run(m, 0.8, (t) => ({ pitch: -1, jump: t < 0.05 }));
    run(m, 0.05, { pitch: -1, roll: 1 });
    run(m, 0.3, { pitch: -1 });
    expect(forwardOf(m.cars[0]).y).toBeGreaterThan(-0.1);
  });

  it('raises the nose at once with S held from the floor', () => {
    const m = onFloor();
    run(m, 0.1, { throttle: -1, pitch: 1 });
    run(m, 0.5, (t) => ({ jump: t < 0.2, throttle: -1, pitch: 1 }));
    expect(forwardOf(m.cars[0]).y).toBeGreaterThan(0.3);
  });

  it('gets back onto its wheels after flips along and into walls', () => {
    const s = surface();
    for (const x of [24, 27, 30, 32, 34]) for (const [fx, fz] of [[1, 0], [0.8, 0.6], [0, 1]]) for (const keys of [flips.forward, flips.right]) {
      const m = playing();
      m.ball.active = false;
      put(m, 0, v3(x, 0.3, -10), v3(fx, 0, fz), v3(0, 1, 0), v3(fx * 14, 0, fz * 14));
      const c = m.cars[0];
      let dodged = false;
      let landed = false;
      // Long enough for a car that hits the wall in mid-flip to drop back to the floor.
      run(m, 5, (t) => ({ ...keys, jump: t < 0.15 || (t >= 0.3 && t < 0.38) }), (ev) => {
        dodged ||= ev.some((e) => e.type === 'dodge');
        if (!dodged || !c.grounded) return;
        landed = true;
        FIELDS.standard.sample(c.pos.x, c.pos.y, c.pos.z, s);
        expect(dot(upOf(c), v3(s.nx, s.ny, s.nz)), `x ${x}, facing ${fx},${fz}`).toBeGreaterThan(0.85);
        return true;
      });
      expect(landed, `x ${x}, facing ${fx},${fz}`).toBe(dodged);
    }
  });

  it('gives air control back after a flip high up, once a direction is pressed again', () => {
    const tilt = (release: boolean) => {
      const m = onFloor();
      put(m, 0, v3(0, 14, 0), v3(0, 0, 1));
      run(m, 0.05);
      run(m, 0.8, (t) => ({ pitch: -1, jump: t < 0.05 }));
      if (release) run(m, 0.05);
      run(m, 0.3, { pitch: -1 });
      return forwardOf(m.cars[0]).y;
    };
    expect(tilt(false)).toBeGreaterThan(-0.05);
    expect(tilt(true)).toBeLessThan(-0.3);
  });

  it('stops a flip early when the stick is held against it', () => {
    const lowest = (pitch: number) => {
      const m = onFloor();
      put(m, 0, v3(0, 14, 0), v3(0, 0, 1));
      let min = 1;
      run(m, 0.65, (t) => ({ pitch: t < 0.1 ? -1 : pitch, jump: t < 0.05 }), () => { min = Math.min(min, upOf(m.cars[0]).y); });
      return min;
    };
    expect(lowest(-1)).toBeLessThan(-0.9);
    expect(lowest(1)).toBeGreaterThan(-0.3);
  });

  it('double jumps when the stick is inside the deadzone', () => {
    const m = onFloor();
    run(m, 0.1, { jump: true });
    run(m, 0.05);
    const ev = run(m, 0.05, { jump: true, pitch: -0.3 });
    expect(ev.some((e) => e.type === 'dodge')).toBe(false);
    expect(ev.some((e) => e.type === 'jump' && e.second)).toBe(true);
  });
});

describe('air', () => {
  /** Jump at `speed`, turn the nose to `degrees` on the right (left if negative) and hold it there. */
  const turnInAir = (speed: number, degrees: number, boost: boolean) => {
    const m = playing();
    const c = m.cars[0];
    put(m, 0, v3(0, 0.29, -20), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, speed));
    c.boost = 100;
    const heading = (v: { x: number; z: number }) => (Math.atan2(-v.x, v.z) * 180) / Math.PI;
    run(m, 1.25, (t) => ({
      jump: t < 0.2, boost: boost && t > 0.15,
      yaw: t > 0.1 ? Math.max(-1, Math.min(1, (degrees - heading(forwardOf(c))) / 25 + c.spin.y * 0.25)) : 0,
    }));
    expect(c.grounded).toBe(false);
    return { path: heading(c.vel), nose: heading(forwardOf(c)), speed: Math.hypot(c.vel.x, c.vel.z), rise: c.vel.y };
  };

  it.each([[8, 60], [14, 30], [14, -60], [14, 90], [22, -90]])('flies where the nose points when it boosts, at %d m/s turned by %d degrees', (speed, degrees) => {
    const { path, nose, speed: after } = turnInAir(speed, degrees, true);
    expect(Math.abs(nose - degrees)).toBeLessThan(15);
    expect(Math.abs(path - nose)).toBeLessThan(5 + Math.abs(degrees) / 6);
    expect(after).toBeGreaterThan(speed);
  });

  it('keeps flying the same way when the nose turns without boost, and climbs no faster with it', () => {
    const off = turnInAir(14, 60, false);
    expect(Math.abs(off.nose - 60)).toBeLessThan(6);
    expect(Math.abs(off.path)).toBeLessThan(1);
    // The nose is not quite level, so boost itself lifts the car a little.
    expect(Math.abs(turnInAir(14, 60, true).rise - off.rise)).toBeLessThan(0.3);
  });

  it('turns after a flip with a steering key pressed during it, but not with one held since before', () => {
    const turned = (from: number, more?: (t: number) => object) => {
      const m = playing();
      const c = m.cars[0];
      put(m, 0, v3(0, 9, -20), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, 14));
      run(m, 1.1, (t) => ({ pitch: t < 0.3 ? -1 : 0, jump: t > 0.05 && t < 0.15, yaw: t >= from ? 1 : 0, ...more?.(t) }));
      const f = forwardOf(c);
      return Math.atan2(-f.x, f.z);
    };
    const [during, before] = [turned(0.4), turned(0.04)];
    expect(during).toBeGreaterThan(0.5);
    expect(Math.abs(before)).toBeLessThan(0.2);
    // On a gamepad the stick is roll while powerslide is held. Letting go of powerslide is no new push of the stick.
    const stick = turned(2, (t) => (t < 0.4 ? { pitch: 0, roll: 1 } : { pitch: 0, yaw: 1 }));
    expect(Math.abs(stick)).toBeLessThan(0.2);
    // A stick that was only tilted a little can be pushed all the way to steer, but does nothing by itself.
    expect(turned(2, (t) => ({ yaw: t < 0.4 ? 0.25 : 1 }))).toBeGreaterThan(0.5);
    expect(Math.abs(turned(2, () => ({ yaw: 0.25 })))).toBeLessThan(0.2);
  });

  it('sustains an aerial on boost', () => {
    const m = onFloor();
    m.cars[0].boost = 100;
    let top = 0;
    run(m, 3, (t) => ({
      jump: t < 0.2, boost: t > 0.3,
      pitch: t > 0.05 && forwardOf(m.cars[0]).y < 0.9 && upOf(m.cars[0]).y > 0 ? 0.8 : 0,
    }), () => { top = Math.max(top, m.cars[0].pos.y); });
    expect(top).toBeGreaterThan(8);
  });

  it('responds to each axis in the stated direction and settles', () => {
    const spinAfter = (c: object) => {
      const m = onFloor();
      put(m, 0, v3(0, 12, 0), v3(0, 0, 1));
      run(m, 0.25, c);
      return { m, spin: { ...m.cars[0].spin }, f: forwardOf(m.cars[0]), u: upOf(m.cars[0]) };
    };
    expect(spinAfter({ pitch: 1 }).f.y).toBeGreaterThan(0.1);
    expect(spinAfter({ yaw: 1 }).f.x).toBeLessThan(-0.1);
    expect(spinAfter({ roll: 1 }).u.x).toBeLessThan(-0.1);
    const { m } = spinAfter({ pitch: 1, roll: 1 });
    const before = len(m.cars[0].spin);
    run(m, 0.8);
    expect(len(m.cars[0].spin)).toBeLessThan(before * 0.25);
  });

  it.each([['roof', v3(0, -1, 0)], ['side', v3(1, 0.05, 0)]])('rights itself from its %s', (_n, up) => {
    const m = onFloor();
    put(m, 0, v3(0, 0.6, 0), v3(0, 0, 1), up);
    run(m, 1.5);
    if (upOf(m.cars[0]).y < 0.5) {
      expect(m.cars[0].grounded).toBe(false);
      run(m, 0.1, { jump: true });
      run(m, 1.8);
    }
    expect(upOf(m.cars[0]).y).toBeGreaterThan(0.95);
    expect(m.cars[0].grounded).toBe(true);
  });
});

describe('boost', () => {
  it('drains to zero and then stops pushing', () => {
    const m = onFloor(5, -45);
    run(m, 1.1, { boost: true });
    expect(m.cars[0].boost).toBe(0);
    expect(m.cars[0].boosting).toBe(false);
  });

  it('collects small and large pads, which recharge', () => {
    const m = onFloor();
    const small = m.pads.find((p) => !p.large && p.x === 0 && p.z === -24)!;
    placeCar(m.cars[0], small.x, small.z, 0, 50);
    run(m, 0.02);
    expect(m.cars[0].boost).toBe(62);
    run(m, 1);
    expect(m.cars[0].boost).toBe(62);
    run(m, 3.1);
    expect(m.cars[0].boost).toBe(74);

    const large = m.pads.find((p) => p.large)!;
    placeCar(m.cars[0], large.x, large.z, 0, 5);
    run(m, 0.02);
    expect(m.cars[0].boost).toBe(100);
    expect(large.cooldown).toBeCloseTo(10, 1);
  });

  it('does not use up a pad when the tank is full', () => {
    const m = onFloor();
    placeCar(m.cars[0], 0, -24, 0, 100);
    run(m, 0.1);
    expect(m.pads.every((p) => p.cooldown === 0)).toBe(true);
  });

  it('lays pads out fairly for both teams', () => {
    const { pads } = playing();
    for (const p of pads) expect(pads.some((q) => q.large === p.large && q.x === -p.x && q.z === -p.z)).toBe(true);
  });

  it('turns supersonic near top speed and drops out when slow', () => {
    const m = onFloor(0, -48);
    m.cars[0].boost = 100;
    run(m, 2.6, { throttle: 1, boost: true });
    expect(m.cars[0].supersonic).toBe(true);
    run(m, 0.3, { throttle: -1 });
    expect(m.cars[0].supersonic).toBe(false);
  });
});

describe('hitting the ball', () => {
  const hit = (speed: number, offsetX = 0) => {
    const m = onFloor(0, -10);
    m.ball.pos = v3(offsetX, BALL.radius, 0);
    put(m, 0, v3(0, 0.28, -4), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, speed));
    let strength = 0;
    run(m, 1.2, { throttle: speed / CAR.cruiseSpeed }, (ev) => {
      const h = ev.find((e) => e.type === 'hit');
      if (h?.type === 'hit') { strength = h.strength; return true; }
      return false;
    });
    return { strength, vel: { ...m.ball.vel } };
  };

  it('drives it forward, faster for a faster hit', () => {
    const slow = hit(7);
    const fast = hit(20);
    expect(slow.vel.z).toBeGreaterThan(5);
    expect(fast.vel.z).toBeGreaterThan(slow.vel.z * 1.6);
    expect(fast.vel.z).toBeGreaterThan(20);
    expect(fast.strength).toBeGreaterThan(slow.strength);
  });

  it('sends it away from the side that was hit', () => {
    // The ball sits to the car's left (+X), so the car touches it right of center.
    expect(hit(12, 0.6).vel.x).toBeGreaterThan(2);
    expect(hit(12, -0.6).vel.x).toBeLessThan(-2);
  });

  it('can carry the ball on the roof without launching it', () => {
    const m = onFloor(0, 0);
    m.ball.pos = v3(0, 0.28 + 0.25 + BALL.radius + 0.05, 0);
    run(m, 0.5);
    expect(m.ball.pos.y).toBeGreaterThan(1.3);
    expect(m.ball.pos.y).toBeLessThan(1.7);
  });
});

describe('cars colliding', () => {
  it('pushes the car that is hit and slows the one that hits', () => {
    const m = playing();
    put(m, 1, v3(0, 0.29, 0), v3(1, 0, 0));
    put(m, 0, v3(0, 0.29, -3), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, 12));
    const ev = run(m, 0.4, {}, (e) => e.some((x) => x.type === 'bump'));
    expect(ev.some((e) => e.type === 'bump')).toBe(true);
    expect(m.cars[1].vel.z).toBeGreaterThan(4);
    expect(m.cars[0].vel.z).toBeLessThan(10);
    run(m, 1);
    expect(m.cars.every((c) => !c.demolished)).toBe(true);
  });
});

describe('demolitions', () => {
  const ram = (speed: number, sameTeam = false) => {
    const m = playing({ teamSize: 2 });
    const victim = sameTeam ? 1 : 2;
    put(m, victim, v3(0, 0.29, 0), v3(1, 0, 0));
    put(m, 0, v3(0, 0.29, -5), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, speed));
    m.cars[0].boost = 100;
    const ev = run(m, 0.4, { throttle: 1, boost: speed > 20 }, (e) => e.some((x) => x.type === 'demo' || x.type === 'bump'));
    return { m, ev, victim: m.cars[victim] };
  };

  it('destroys an opponent only when supersonic, never a teammate', () => {
    const hit = ram(23);
    expect(hit.victim.demolished).toBe(true);
    expect(len(hit.m.cars[0].vel)).toBeGreaterThan(20);
    expect(hit.m.stats[0].demos).toBe(1);
    expect(ram(15).victim.demolished).toBe(false);
    const mate = ram(23, true);
    expect(mate.victim.demolished).toBe(false);
    expect(mate.ev.some((e) => e.type === 'bump')).toBe(true);
  });

  it('takes the wreck out of play', () => {
    const { m, victim } = ram(23);
    const p = { ...victim.pos };
    m.ball.pos = v3(p.x - 4, 1, p.z);
    m.ball.vel = v3(20, 0, 0);
    const ev = run(m, 0.4);
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
    expect(m.ball.pos.x).toBeGreaterThan(p.x + 2);
  });

  it('respawns after 3 seconds in its own half, on its wheels, with kickoff boost', () => {
    const { m, victim } = ram(23);
    run(m, 2.9);
    expect(victim.demolished).toBe(true);
    run(m, 0.2);
    expect(victim.demolished).toBe(false);
    expect(victim.pos.z).toBeGreaterThan(0);
    expect(upOf(victim).y).toBeGreaterThan(0.99);
    expect(victim.boost).toBe(BOOST.kickoff);
  });

  it('is back for the next kickoff if a goal is scored meanwhile', () => {
    const { m, victim } = ram(23);
    m.ball.pos = v3(0, 1, 53);
    m.ball.vel = v3(0, 0, 5);
    run(m, MATCH.celebration + 1 / TICK_RATE + 0.05);
    expect(m.phase).toBe('countdown');
    expect(victim.demolished).toBe(false);
  });
});
