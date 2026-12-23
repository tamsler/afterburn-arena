import { ARENA } from './constants';
import { clamp, smoothstep } from './math';
import { SIZES, type SizeId } from './sizes';

/** Signed distance to the nearest arena surface (positive inside) and the inward normal there. */
export interface Surface { d: number; nx: number; ny: number; nz: number }

export const surface = (): Surface => ({ d: 0, nx: 0, ny: 1, nz: 0 });

interface Outline { d: number; nx: number; nz: number }
export interface OutlinePoint { x: number; z: number; nx: number; nz: number }

/** The walls, floor, ceiling and goals of an arena of one size. */
export interface Field {
  readonly halfWidth: number;
  readonly halfLength: number;
  /** Distance to the nearest surface and the way to it. Writes to `out` and returns it. */
  sample(x: number, y: number, z: number, out: Surface): Surface;
  /** Radius of the floor curve. It shrinks to nothing beside the goals so the mouth is flat. */
  floorCurve(x: number, z: number): number;
  /** The outline as points with inward normals, in order, for building meshes. */
  outlinePoints(spacing: number): OutlinePoint[];
}

const {
  height: H, cornerCut: CUT, cornerRadius: RC, curve: R,
  goalHalfWidth: GW, goalHeight: GH, goalDepth: GD, goalCurve: RG, goalTaper: TAPER,
} = ARENA;

function createField({ halfWidth: HX, halfLength: HZ }: { halfWidth: number; halfLength: number }): Field {
  // The outline is an octagon rounded by RC. Its inner polygon is the outline inset by RC, and
  // distance to the outline is RC minus the distance to that polygon.
  const SUM = HX + HZ - CUT - Math.SQRT2 * RC;
  const IX = HX - RC;
  const IZ = HZ - RC;
  const V1Z = SUM - IX; // where the side edge meets the corner edge
  const V2X = SUM - IZ; // where the corner edge meets the end edge

  /** Distance to the vertical walls in the horizontal plane, ignoring goals. */
  function outline(x: number, z: number, out: Outline): void {
    const ax = Math.abs(x);
    const az = Math.abs(z);
    const sx = x < 0 ? -1 : 1;
    const sz = z < 0 ? -1 : 1;
    const a = IX - ax;
    const b = IZ - az;
    const c = (SUM - ax - az) * Math.SQRT1_2;
    if (a >= 0 && b >= 0 && c >= 0) {
      if (a <= b && a <= c) { out.d = a + RC; out.nx = -sx; out.nz = 0; }
      else if (b <= c) { out.d = b + RC; out.nx = 0; out.nz = -sz; }
      else { out.d = c + RC; out.nx = -sx * Math.SQRT1_2; out.nz = -sz * Math.SQRT1_2; }
      return;
    }
    // Closest point on the three edges of the inner polygon.
    let cx = IX;
    let cz = clamp(az, 0, V1Z);
    let best = (ax - cx) ** 2 + (az - cz) ** 2;
    const ex = clamp(ax, 0, V2X);
    const e2 = (ax - ex) ** 2 + (az - IZ) ** 2;
    if (e2 < best) { best = e2; cx = ex; cz = IZ; }
    const dx = V2X - IX;
    const dz = IZ - V1Z;
    const t = clamp(((ax - IX) * dx + (az - V1Z) * dz) / (dx * dx + dz * dz), 0, 1);
    const tx = IX + dx * t;
    const tz = V1Z + dz * t;
    const t2 = (ax - tx) ** 2 + (az - tz) ** 2;
    if (t2 < best) { best = t2; cx = tx; cz = tz; }
    const l = Math.sqrt(best) || 1e-9;
    out.d = RC - l;
    out.nx = (sx * (cx - ax)) / l;
    out.nz = (sz * (cz - az)) / l;
  }

  function floorCurve(x: number, z: number): number {
    const ax = Math.abs(x);
    if (ax >= GW + TAPER || Math.abs(z) < HZ - R * 2) return R;
    return R * smoothstep(GW + 0.2, GW + TAPER, ax);
  }

  const o: Outline = { d: 0, nx: 0, nz: 0 };

  function sample(x: number, y: number, z: number, out: Surface): Surface {
    const ax = Math.abs(x);
    const az = Math.abs(z);
    const sx = x < 0 ? -1 : 1;
    const sz = z < 0 ? -1 : 1;
    const inMouth = ax < GW && y < GH;

    if (az > HZ) return sampleGoal(ax, y, az, sx, sz, inMouth, out);

    if (inMouth && az > HZ - 12) {
      // In front of the opening the end wall is only its rim: the posts and the crossbar.
      const post = GW - ax;
      const bar = GH - y;
      const depth = HZ - az;
      const e = Math.min(post, bar);
      const l = Math.hypot(e, depth) || 1e-9;
      if (y <= l) { out.d = y; out.nx = 0; out.ny = 1; out.nz = 0; return out; }
      out.d = l;
      out.nx = post < bar ? (-sx * post) / l : 0;
      out.ny = post < bar ? 0 : -bar / l;
      out.nz = (-sz * depth) / l;
      return out;
    }

    outline(x, z, o);
    const top = H - y;
    const nearFloor = y < top;
    const v = nearFloor ? y : top;
    const vn = nearFloor ? 1 : -1;
    const r = nearFloor ? floorCurve(x, z) : R;
    if (o.d < r && v < r) {
      const ka = r - o.d;
      const kb = r - v;
      const l = Math.hypot(ka, kb) || 1e-9;
      out.d = r - l;
      out.nx = (o.nx * ka) / l;
      out.ny = (vn * kb) / l;
      out.nz = (o.nz * ka) / l;
    } else if (o.d < v) {
      out.d = o.d; out.nx = o.nx; out.ny = 0; out.nz = o.nz;
    } else {
      out.d = v; out.nx = 0; out.ny = vn; out.nz = 0;
    }
    return out;
  }

  function sampleGoal(
    ax: number, y: number, az: number, sx: number, sz: number, inMouth: boolean, out: Surface,
  ): Surface {
    if (!inMouth) {
      // Inside solid wall: leave by the shortest way, back into the arena or into the goal.
      const back = az - HZ;
      const side = ax - GW;
      const over = y - GH;
      const into = Math.max(side, over);
      out.nx = 0; out.ny = 0; out.nz = 0;
      if (back < into) { out.d = -back; out.nz = -sz; }
      else if (side > over) { out.d = -side; out.nx = -sx; }
      else { out.d = -over; out.ny = -1; }
      if (y < out.d) { out.d = y; out.nx = 0; out.ny = 1; out.nz = 0; }
      return out;
    }
    const side = GW - ax;
    const top = GH - y;
    const back = HZ + GD - az;
    out.d = y; out.nx = 0; out.ny = 1; out.nz = 0;
    if (top < out.d) { out.d = top; out.ny = -1; }
    if (side < out.d) { out.d = side; out.nx = -sx; out.ny = 0; }
    if (back < RG) {
      // The back wall curves into whichever surface is next to it.
      const { d, nx, ny } = out;
      if (d < RG) {
        const ka = RG - back;
        const kb = RG - d;
        const l = Math.hypot(ka, kb) || 1e-9;
        out.d = RG - l;
        out.nx = (nx * kb) / l;
        out.ny = (ny * kb) / l;
        out.nz = (-sz * ka) / l;
        return out;
      }
    }
    if (back < out.d) { out.d = back; out.nx = 0; out.ny = 0; out.nz = -sz; }
    return out;
  }

  function outlinePoints(spacing: number): OutlinePoint[] {
    const pts: OutlinePoint[] = [];
    const line = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / spacing));
      for (let i = 0; i < n; i++) {
        const t = i / n;
        pts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, nx, nz });
      }
    };
    const arc = (cx: number, cz: number, a0: number, a1: number) => {
      const n = Math.max(3, Math.ceil((Math.abs(a1 - a0) * RC) / Math.min(spacing, 0.8)));
      for (let i = 0; i < n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        pts.push({ x: cx + Math.cos(a) * RC, z: cz + Math.sin(a) * RC, nx: -Math.cos(a), nz: -Math.sin(a) });
      }
    };
    const q = Math.PI / 4;
    const s = Math.SQRT1_2;
    const k = RC * s;
    // Counter-clockwise from the middle of the +X side.
    line(HX, -V1Z, HX, V1Z, -1, 0);
    arc(IX, V1Z, 0, q);
    line(IX + k, V1Z + k, V2X + k, IZ + k, -s, -s);
    arc(V2X, IZ, q, 2 * q);
    line(V2X, HZ, -V2X, HZ, 0, -1);
    arc(-V2X, IZ, 2 * q, 3 * q);
    line(-V2X - k, IZ + k, -IX - k, V1Z + k, s, -s);
    arc(-IX, V1Z, 3 * q, 4 * q);
    line(-HX, V1Z, -HX, -V1Z, 1, 0);
    arc(-IX, -V1Z, 4 * q, 5 * q);
    line(-IX - k, -V1Z - k, -V2X - k, -IZ - k, s, s);
    arc(-V2X, -IZ, 5 * q, 6 * q);
    line(-V2X, -HZ, V2X, -HZ, 0, 1);
    arc(V2X, -IZ, 6 * q, 7 * q);
    line(V2X + k, -IZ - k, IX + k, -V1Z - k, -s, s);
    arc(IX, -V1Z, 7 * q, 8 * q);
    return pts;
  }

  return { halfWidth: HX, halfLength: HZ, sample, floorCurve, outlinePoints };
}

export const FIELDS: Record<SizeId, Field> = { standard: createField(SIZES.standard), large: createField(SIZES.large) };
