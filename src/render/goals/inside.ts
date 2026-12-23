import * as THREE from 'three';
import type { ArenaId } from '../../arenas';
import { ARENA } from '../../sim/constants';
import { GLSL } from '../palette';
import { dice, EDGE } from './parts';
import { REACT, type Reactions } from './reactions';

const { goalHalfWidth: GW, goalHeight: GH, goalDepth: GD, goalCurve: R } = ARENA;
const FLAT = GD - R;
/** Depth from which the inside gives way. Up to there, posts and bar are right behind it. */
export const LOOSE = 1.5;

/**
 * The inside of a goal, exactly where cars touch it: straight walls and a top, with a back wall that curves
 * into all of its neighbors. `uv` is measured in meters along the surface. It runs from the back wall
 * outward without a jump, so a pattern only breaks at the edges between top and sides.
 */
export function insideShape(): THREE.BufferGeometry {
  // Depths from the mouth to the back wall, and how far each has curved inward.
  const path: { z: number; inset: number; left: number }[] = [];
  // It begins behind the lit edge, whose inner side lies in the same plane.
  for (let i = 0; i < 9; i++) {
    const z = EDGE + 0.01 + ((FLAT - EDGE) * i) / 9;
    path.push({ z, inset: 0, left: FLAT - z + (R * Math.PI) / 2 });
  }
  for (let i = 0; i <= 9; i++) {
    const a = (i / 9) * (Math.PI / 2);
    path.push({ z: FLAT + R * Math.sin(a), inset: R * (1 - Math.cos(a)), left: R * (Math.PI / 2 - a) });
  }
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const panel = (rows: number, cols: number, at: (r: number, c: number) => [x: number, y: number, z: number, u: number, v: number], flip: boolean) => {
    const first = pos.length / 3;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const [x, y, z, u, v] = at(r, c / (cols - 1));
      pos.push(x, y, z);
      uv.push(u, v);
    }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const a = first + r * cols + c;
      const quad = [a, a + 1, a + cols, a + 1, a + cols + 1, a + cols];
      index.push(...(flip ? quad.reverse() : quad));
    }
  };
  for (const s of [-1, 1]) {
    panel(path.length, 9, (r, t) => {
      const { z, inset, left } = path[r];
      const y = inset + (GH - inset * 2) * t;
      return [s * (GW - inset), y, z, s * (GW - R + left), y];
    }, s < 0);
  }
  // Top, back wall and the curve at its foot are one band.
  const band = [
    ...path.map(({ z, inset, left }) => ({ z, y: GH - inset, half: GW - inset, v: GH - R + left })),
    // As many rows as the sides have, so that no slit opens between them when they move.
    ...[1, 2, 3, 4, 5, 6, 7].map((i) => ({ z: GD, y: GH - R - ((GH - R * 2) * i) / 8, half: GW - R, v: GH - R - ((GH - R * 2) * i) / 8 })),
    ...path.slice(9).reverse().map(({ z, inset, left }) => ({ z, y: inset, half: GW - inset, v: R - left })),
  ];
  panel(band.length, 37, (r, t) => {
    const { z, y, half, v } = band[r];
    const x = half * (t * 2 - 1);
    return [x, y, z, x, v];
  }, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** Cells along one side of the pattern of cracks, before it repeats. */
const CELLS = 8;
/**
 * Straight cracks, as in ice: for each place the distance to the nearest border between cells around scattered points.
 * The pattern never changes, so it is worked out once instead of for every pixel that is drawn.
 */
export function cracks(size = 384): THREE.DataTexture {
  const rnd = dice(23);
  // Points keep some distance from the border of their square, so that only direct neighbors matter.
  const at = Array.from({ length: CELLS * CELLS }, () => [rnd(0.14, 0.86), rnd(0.14, 0.86)]);
  const wrap = (i: number) => (i + CELLS) % CELLS;
  const data = new Uint16Array(size * size);
  const step = CELLS / size;
  const near = new Float64Array(50);
  for (let cy = 0; cy < CELLS; cy++) for (let cx = 0; cx < CELLS; cx++) {
    // The points that matter anywhere in this square.
    for (let k = 0; k < 25; k++) {
      const [i, j] = [cx + (k % 5) - 2, cy + Math.floor(k / 5) - 2];
      const p = at[wrap(j) * CELLS + wrap(i)];
      near[k * 2] = i + p[0];
      near[k * 2 + 1] = j + p[1];
    }
    for (let py = Math.ceil(cy / step - 0.5); (py + 0.5) * step < cy + 1; py++) for (let px = Math.ceil(cx / step - 0.5); (px + 0.5) * step < cx + 1; px++) {
      const x = (px + 0.5) * step, y = (py + 0.5) * step;
      let first = Infinity, fx = 0, fy = 0;
      for (let k = 0; k < 50; k += 2) {
        const dx = near[k] - x, dy = near[k + 1] - y, d = dx * dx + dy * dy;
        if (d < first) { first = d; fx = near[k]; fy = near[k + 1]; }
      }
      let border = 1;
      for (let k = 0; k < 50; k += 2) {
        const tx = near[k] - fx, ty = near[k + 1] - fy, long = tx * tx + ty * ty;
        if (long > 1e-12) border = Math.min(border, (((near[k] + fx) / 2 - x) * tx + ((near[k + 1] + fy) / 2 - y) * ty) / Math.sqrt(long));
      }
      data[py * size + px] = THREE.DataUtils.toHalfFloat(Math.max(border, 0));
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** The number under which the shader knows the inside of each arena's goal. */
export const INSIDES: Record<ArenaId, number> = { neon: 0, daylight: 1, dunes: 2, aurora: 3 };

/**
 * The inside of the goals. Net and cloth hang almost still, and billow outward when a goal explodes in front of them.
 * What is interpolated is `centroid`: a wall seen from its edge covers only a sliver of a pixel, and values taken
 * from the middle of that pixel can be infinite. Bloom would make a white flash of it.
 */
export const insideMaterial = (shared: Record<string, THREE.IUniform>, reactions: Reactions, look: THREE.IUniform<number>): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { ...shared, ...reactions, uInside: look, uCracks: { value: cracks() } },
  vertexShader: /* glsl */ `
    uniform float uTime; uniform int uInside;
    ${REACT}
    uniform vec3 uBlast[2];
    centroid varying vec2 vAt; centroid varying vec3 vIn; centroid varying float vSwell; centroid varying float vFar; flat varying int vEnd;
    void main() {
      vEnd = goalEnd(modelMatrix);
      vAt = uv; vIn = position;
      vFar = distance(position, uBlast[vEnd]);
      // It is fixed to the posts and to the ground, and only ever gives way outward, so nothing passes through it.
      float loose = uInside == 1 || uInside == 2 ? smoothstep(${LOOSE.toFixed(1)}, 3.8, position.z) * smoothstep(0.1, 2.2, position.y) : 0.0;
      float age = uAge[vEnd] - vFar * 0.03;
      float swell = age > 0.0 ? exp(-age * 1.5) * (0.55 + 0.45 * cos(age * 9.0 - vFar * 0.5)) * (1.0 - exp(-age * 14.0)) : 0.0;
      // Only the place counts here, not where the pattern is, which jumps at the edges between top and sides.
      vSwell = loose * (swell + 0.035 * (1.0 + sin(uTime * 0.9 + position.x * 0.7 + position.y * 0.4 + position.z * 0.6)));
      vec3 out3 = normalize(position - vec3(0.0, 2.2, 3.5));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position + out3 * vSwell * 1.1, 1.0);
    }`,
  fragmentShader: /* glsl */ `${GLSL}
    ${REACT}
    uniform float uExcite; uniform vec3 uFlash; uniform int uInside; uniform sampler2D uCracks;
    centroid varying vec2 vAt; centroid varying vec3 vIn; centroid varying float vSwell; centroid varying float vFar; flat varying int vEnd;

    /** Frames of light one behind the other, and hexagons at the end. */
    vec3 tunnel(vec3 team, float px) {
      float frame = gridLine(vIn.z - 0.75, 1.5, 0.05) * step(vIn.z, ${FLAT.toFixed(1)});
      float run = pulse(vIn.z * 0.17 - uRun[vEnd] * 1.1, 6.0);
      float hex = 1.0 - smoothstep(0.02, 0.05 + px * 0.8, hexEdge(vAt / 1.1));
      hex = mix(0.22, hex, 1.0 - smoothstep(0.1, 0.5, px));
      float ring = pulse(length(vec2(vIn.x, vIn.y - 2.6)) * 0.2 - uRun[vEnd] * 0.8, 5.0);
      float back = smoothstep(${(FLAT - 0.4).toFixed(1)}, ${(FLAT + 0.6).toFixed(1)}, vIn.z);
      return vec3(0.004, 0.006, 0.014) + team * (0.05 * vIn.z / ${GD.toFixed(1)} + frame * (0.4 + 1.2 * run) + hex * (0.035 + back * (0.17 + 0.5 * ring)));
    }
    /** Rope knotted into diamonds, in front of dark cloth. */
    vec3 net(vec3 team, float px) {
      vec2 r = vec2(vAt.x + vAt.y, vAt.x - vAt.y) * 0.7071;
      float rope = max(gridLine(r.x, 0.6, 0.02), gridLine(r.y, 0.6, 0.02));
      vec2 k = abs(fract(r / 0.6 - 0.5) - 0.5) * 0.6;
      float knot = (1.0 - smoothstep(0.035, 0.05 + px, length(k))) * (1.0 - smoothstep(0.02, 0.06, px));
      float fold = 0.8 + 0.2 * sin(vAt.x * 2.4 + sin(vAt.y * 0.8)) + vSwell * 0.5;
      vec3 c = team * vec3(0.26, 0.21, 0.27) * fold * (0.6 + 0.4 * vIn.z / ${GD.toFixed(1)}) + vec3(0.008);
      c = mix(c, vec3(0.44, 0.47, 0.50) * (0.8 + 0.2 * fold), max(rope * 0.8, knot));
      return mix(c, team * 0.8, 1.0 - smoothstep(0.42, 0.46, vIn.z));
    }
    /** Woven bands with stepped diamonds, and hems that glow. */
    vec3 cloth(vec3 team, float px) {
      vec2 cell = abs(fract(vAt / 1.6) - 0.5) * 2.0;
      vec2 stair = floor(cell * 5.0 + 0.001) / 5.0;
      float s = stair.x + stair.y;
      float diamond = step(0.75, s) - step(1.05, s);
      float core = step(s, 0.25);
      // From afar the pattern would shimmer, so it fades to an even color, bright enough to tell the teams apart.
      float fine = 1.0 - smoothstep(0.03, 0.16, px);
      diamond = mix(1.5, diamond, fine); core = mix(0.25, core, fine);
      float thread = 1.0 + 0.16 * sin(vAt.x * 70.0) * sin(vAt.y * 70.0) * (1.0 - smoothstep(0.004, 0.03, px));
      float fold = 0.78 + 0.22 * sin(vAt.x * 1.9 + 0.6 * sin(vAt.y * 0.9)) + vSwell * 0.5;
      vec3 c = (vec3(0.042, 0.029, 0.026) + team * (diamond * 0.085 + core * 0.2)) * thread * fold;
      float hem = gridLine(vIn.z - 1.1, 2.2, 0.03) * step(vIn.z, ${FLAT.toFixed(1)});
      float beat = pulse(uRun[vEnd] * 0.5 - vIn.z * 0.09, 3.0);
      return c + team * hem * (0.22 + 0.5 * beat * (0.4 + uNear[vEnd]) + 1.6 * showing(vEnd));
    }
    /** Black ice with cracks, lit from deep inside. The light of a goal runs through it. */
    vec3 ice(vec3 team, float px) {
      float a = texture2D(uCracks, vAt * ${(0.42 / CELLS).toFixed(5)}).r, b = texture2D(uCracks, vAt * ${(1.1 / CELLS).toFixed(5)} + 0.4).r;
      float wide = 1.0 - smoothstep(0.012, 0.022 + px * 0.42, a);
      float thin = (1.0 - smoothstep(0.015, 0.03 + px * 1.1, b)) * (1.0 - smoothstep(0.1, 0.4, px));
      float crack = wide + 0.3 * thin + 0.5 * exp(-a * 9.0);
      float cloud = noise(vAt * 0.8 + 3.0);
      float deep = vIn.z / ${GD.toFixed(1)};
      float wave = vFar - uAge[vEnd] * 9.0;
      float flash = 3.0 * exp(-wave * wave * 0.25) * showing(vEnd);
      return vec3(0.010, 0.018, 0.030) * (0.6 + cloud) + team * (0.03 + 0.08 * deep) * (0.35 + cloud)
        + mix(team, vec3(0.7, 0.8, 0.9), 0.05) * crack * (0.14 + 0.32 * deep + flash) * (0.75 + 0.25 * sin(uRun[vEnd] * 2.9 + cloud * 9.0));
    }
    void main() {
      vec3 team = goalColor(vEnd, 0.0);
      float px = max(fwidth(vAt.x), fwidth(vAt.y));
      vec3 c = uInside == 0 ? tunnel(team, px) : uInside == 1 ? net(team, px) : uInside == 2 ? cloth(team, px) : ice(team, px);
      // Light from the edge of the mouth, and shade in the corners.
      c += team * exp(-vIn.z * 0.9) * 0.05;
      c *= 0.55 + 0.45 * smoothstep(0.0, 1.6, vIn.y);
      c *= 1.0 + 0.5 * uNear[vEnd] + (uInside == 1 ? 0.5 : 1.3) * showing(vEnd) + 0.3 * uExcite;
      gl_FragColor = vec4(c + uFlash * 0.05, 1.0);
    }`,
});
