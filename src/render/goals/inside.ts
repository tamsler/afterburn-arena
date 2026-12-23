import * as THREE from 'three';
import { ARENA } from '../../sim/constants';
import { GLSL } from '../palette';
import { EDGE } from './parts';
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
    ...[1, 2, 3].map((i) => ({ z: GD, y: GH - R - ((GH - R * 2) * i) / 4, half: GW - R, v: GH - R - ((GH - R * 2) * i) / 4 })),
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

/**
 * Cloth inside the goal. It hangs almost still, and billows outward when a goal explodes in front of it.
 * What is interpolated is `centroid`: a wall seen from its edge covers only a sliver of a pixel, and values taken
 * from the middle of that pixel can be infinite. Bloom would make a white flash of it.
 */
export const insideMaterial = (shared: Record<string, THREE.IUniform>, reactions: Reactions): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { ...shared, ...reactions },
  vertexShader: /* glsl */ `
    uniform float uTime;
    ${REACT}
    uniform vec3 uBlast[2];
    centroid varying vec2 vAt; centroid varying vec3 vIn; centroid varying float vSwell; flat varying int vEnd;
    void main() {
      vEnd = goalEnd(modelMatrix);
      vAt = uv; vIn = position;
      // It is fixed to the posts and to the ground, and only ever gives way outward, so nothing passes through it.
      float loose = smoothstep(${LOOSE.toFixed(1)}, 3.8, position.z) * smoothstep(0.1, 2.2, position.y);
      float d = distance(position, uBlast[vEnd]);
      float age = uAge[vEnd] - d * 0.03;
      float swell = age > 0.0 ? exp(-age * 1.5) * (0.55 + 0.45 * cos(age * 9.0 - d * 0.5)) * (1.0 - exp(-age * 14.0)) : 0.0;
      vSwell = loose * (swell + 0.035 * (1.0 + sin(uTime * 0.9 + uv.x * 0.7 + uv.y * 0.4)));
      vec3 out3 = normalize(position - vec3(0.0, 2.2, 3.5));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position + out3 * vSwell * 1.1, 1.0);
    }`,
  fragmentShader: /* glsl */ `${GLSL}
    ${REACT}
    uniform float uExcite; uniform vec3 uFlash;
    centroid varying vec2 vAt; centroid varying vec3 vIn; centroid varying float vSwell; flat varying int vEnd;
    void main() {
      vec3 team = goalColor(vEnd, 0.0);
      float px = max(fwidth(vAt.x), fwidth(vAt.y));
      // Woven bands: stepped diamonds, framed by borders with a zigzag.
      vec2 q = vAt;
      vec2 cell = abs(fract(q / 1.6) - 0.5) * 2.0;
      vec2 stair = floor(cell * 5.0 + 0.001) / 5.0;
      float s = stair.x + stair.y;
      float diamond = step(0.75, s) - step(1.05, s);
      float core = step(s, 0.25);
      // From afar the pattern would shimmer, so it fades to an even color, bright enough to tell the teams apart.
      float fine = 1.0 - smoothstep(0.03, 0.16, px);
      diamond = mix(1.5, diamond, fine); core = mix(0.25, core, fine);
      float thread = 1.0 + 0.16 * sin(q.x * 70.0) * sin(q.y * 70.0) * (1.0 - smoothstep(0.004, 0.03, px));
      float fold = 0.78 + 0.22 * sin(q.x * 1.9 + 0.6 * sin(q.y * 0.9)) + vSwell * 0.5;
      vec3 c = (vec3(0.042, 0.029, 0.026) + team * (diamond * 0.085 + core * 0.2)) * thread * fold;
      // Hems that glow, seen one behind the other through the mouth.
      // The derivative in gridLine is only defined outside of a condition.
      float hem = gridLine(vIn.z - 1.1, 2.2, 0.03) * step(vIn.z, ${FLAT.toFixed(1)});
      float beat = pulse(uRun[vEnd] * 0.5 - vIn.z * 0.09, 3.0);
      c += team * hem * (0.22 + 0.5 * beat * (0.4 + uNear[vEnd]) + 1.6 * showing(vEnd));
      // Light from the edge of the mouth, and shade in the corners.
      c += team * exp(-vIn.z * 0.9) * 0.05;
      c *= 0.55 + 0.45 * smoothstep(0.0, 1.6, vIn.y);
      c *= 1.0 + 0.5 * uNear[vEnd] + 1.3 * showing(vEnd) + 0.3 * uExcite;
      gl_FragColor = vec4(c + uFlash * 0.05, 1.0);
    }`,
});
