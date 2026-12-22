export interface Vec3 { x: number; y: number; z: number }
export interface Quat { x: number; y: number; z: number; w: number }

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const clone = (a: Vec3): Vec3 => ({ x: a.x, y: a.y, z: a.z });
export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const len = (a: Vec3): number => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
export const dist = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function norm(a: Vec3, fallback: Vec3 = { x: 0, y: 1, z: 0 }): Vec3 {
  const l = len(a);
  return l > 1e-9 ? scale(a, 1 / l) : clone(fallback);
}

/** a += b * s, in place. */
export function addTo(a: Vec3, b: Vec3, s = 1): void {
  a.x += b.x * s;
  a.y += b.y * s;
  a.z += b.z * s;
}

/** The part of `a` that lies in the plane with normal `n`. */
export const onPlane = (a: Vec3, n: Vec3): Vec3 => {
  const d = dot(a, n);
  return { x: a.x - n.x * d, y: a.y - n.y * d, z: a.z - n.z * d };
};

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpV = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t),
});
export const smoothstep = (lo: number, hi: number, x: number): number => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Fraction to blend toward a target this step, independent of step size. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export const qIdentity = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 });
export const qClone = (q: Quat): Quat => ({ x: q.x, y: q.y, z: q.z, w: q.w });

export function qMul(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function qNorm(q: Quat): Quat {
  const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}

export function qAxisAngle(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) };
}

export function qRotate(q: Quat, v: Vec3): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + q.y * tz - q.z * ty,
    y: v.y + q.w * ty + q.z * tx - q.x * tz,
    z: v.z + q.w * tz + q.x * ty - q.y * tx,
  };
}

export const qInvRotate = (q: Quat, v: Vec3): Vec3 =>
  qRotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v);

/** Advance an orientation by a world-space angular velocity. */
export function qIntegrate(q: Quat, w: Vec3, dt: number): Quat {
  const speed = len(w);
  if (speed < 1e-9) return q;
  return qNorm(qMul(qAxisAngle(scale(w, 1 / speed), speed * dt), q));
}

export function qSlerp(a: Quat, b: Quat, t: number): Quat {
  let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  const s = d < 0 ? -1 : 1;
  d *= s;
  let ka = 1 - t;
  let kb = t * s;
  if (d < 0.9995) {
    const th = Math.acos(clamp(d, -1, 1));
    const sn = Math.sin(th);
    ka = Math.sin((1 - t) * th) / sn;
    kb = (Math.sin(t * th) / sn) * s;
  }
  return qNorm({
    x: a.x * ka + b.x * kb, y: a.y * ka + b.y * kb, z: a.z * ka + b.z * kb, w: a.w * ka + b.w * kb,
  });
}

/** Orientation whose local +Z is `forward` and whose local +Y is as close as possible to `up`. */
export function qLook(forward: Vec3, up: Vec3): Quat {
  const z = norm(forward, { x: 0, y: 0, z: 1 });
  let x = cross(up, z);
  if (len(x) < 1e-6) x = cross(Math.abs(z.y) > 0.9 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 }, z);
  x = norm(x);
  const y = cross(z, x);
  const t = x.x + y.y + z.z;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return { w: s / 4, x: (y.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - y.x) / s };
  }
  if (x.x > y.y && x.x > z.z) {
    const s = Math.sqrt(1 + x.x - y.y - z.z) * 2;
    return { w: (y.z - z.y) / s, x: s / 4, y: (y.x + x.y) / s, z: (z.x + x.z) / s };
  }
  if (y.y > z.z) {
    const s = Math.sqrt(1 + y.y - x.x - z.z) * 2;
    return { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: s / 4, z: (z.y + y.z) / s };
  }
  const s = Math.sqrt(1 + z.z - x.x - y.y) * 2;
  return { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: s / 4 };
}
