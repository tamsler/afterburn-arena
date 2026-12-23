import * as THREE from 'three';
import type { ArenaId } from '../../arenas';
import type { Frame } from '../../replay/frame';
import { FIRE_AGAIN, FIRE_WAIT, FLASHES, LAPS, WHIP, WORD_END } from '../../shows';
import type { Field } from '../../sim/arena';
import { type Vec3, v3 } from '../../sim/math';
import { GLSL } from '../palette';
import { GLOW, GLOWING } from '../theme';
import { iceCrown, SNOW } from './icecrown';
import { insideMaterial, insideShape, INSIDES } from './inside';
import { neonGate } from './neongate';
import { KINDS, mouthEdge, type P3 } from './parts';
import { GoalReactions, REACT, type Reactions } from './reactions';
import { BANNER, DISPLAY, stadiumGoal } from './stadium';
import { DISC_Y, FIRES, sunGate } from './sungate';

type Shared = Record<string, THREE.IUniform>;

/** How bright the edge of the mouth is. */
const EDGE_GLOW: Record<ArenaId, number> = { neon: 2.8, daylight: 1.7, dunes: 1.7, aurora: 1.9 };

const is = (kind: keyof typeof KINDS) => `abs(vKind - ${KINDS[kind].toFixed(1)}) < 0.5`;

/** The word on the display, as rows of dots. */
const WORD = [
  '.###...###...###..#....',
  '#...#.#...#.#...#.#....',
  '#.....#...#.#...#.#....',
  '#.###.#...#.#####.#....',
  '#...#.#...#.#...#.#....',
  '#...#.#...#.#...#.#....',
  '.####..###..#...#.#####',
];
const dotted = `
  const int WORD[7] = int[7](${WORD.map((row) => parseInt([...row].map((c) => +(c === '#')).join(''), 2)).join()});
  /** Brightness of the display: arrows that point to the middle, and the word after a goal. */
  float display(vec2 at, int end) {
    vec2 d = vec2(at.x, at.y - ${((DISPLAY.low + DISPLAY.high) / 2).toFixed(3)}) / ${DISPLAY.dot.toFixed(3)};
    float px = fwidth(d.x) + fwidth(d.y);
    vec2 cell = floor(d) + 0.5;
    float x = abs(cell.x), y = abs(cell.y);
    float lit = step(fract((x - y) / 7.0 + uRun[end] * 1.3), 0.3) * step(3.0, x);
    if (uAge[end] < ${WORD_END.toFixed(1)}) {
      // Seen from the field, x grows to the left. Every dot of a letter is two wide.
      int col = int(floor((23.0 - cell.x) / 2.0)), row = int(floor(3.5 - cell.y));
      bool on = col >= 0 && col < 23 && row >= 0 && row < 7 && ((WORD[row] >> (22 - col)) & 1) == 1;
      float blink = step(fract(uAge[end] * ${FLASHES.toFixed(1)}), 0.72);
      lit = x < 25.0 ? (on ? 1.3 * blink : 0.0) : step(fract((x - y) / 7.0 - uAge[end] * 3.0), 0.45);
    }
    float dot = 1.0 - smoothstep(0.36, 0.44 + px, length(d - cell));
    return lit * mix(dot, 0.55, smoothstep(0.5, 1.4, px)) + 0.03;
  }
`;

/** One material for the solid parts of all goals. What each part is made of is stored in the shape. */
function solidMaterial(shared: Shared, reactions: Reactions, edge: THREE.IUniform<number>): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, reactions, { uTime: shared.uTime, uExcite: shared.uExcite, uEdge: edge });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        ${REACT}
        uniform float uTurn[2];
        attribute vec4 aSurf; attribute vec3 aKind;
        centroid varying vec4 vSurf; varying float vKind; centroid varying vec3 vAt; centroid varying float vWait; centroid varying float vWave; flat varying int vEnd;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSurf = aSurf; vKind = aKind.x; vAt = position; vWait = aKind.z; vWave = 0.0; vEnd = goalEnd(modelMatrix);
        if (aKind.y != 0.0) {
          float a = uTurn[vEnd] * aKind.y;
          vec2 r = transformed.xy - vec2(0.0, ${DISC_Y.toFixed(3)});
          transformed.xy = vec2(0.0, ${DISC_Y.toFixed(3)}) + vec2(r.x * cos(a) - r.y * sin(a), r.x * sin(a) + r.y * cos(a));
        }
        if (${is('cloth')}) {
          // Banners hang from their upper edge. The explosion makes them whip.
          float low = clamp((${BANNER.top.toFixed(2)} - position.y) / ${BANNER.long.toFixed(2)}, 0.0, 1.0);
          float since = uAge[vEnd] - ${WHIP.toFixed(2)};
          float whip = since > 0.0 ? (1.0 - exp(-since * 8.0)) * exp(-since * 0.9) : 0.0;
          float turn = position.y * 1.25 + uRun[vEnd] * 6.0;
          vWave = cos(turn) * low * (0.12 + whip);
          transformed.z += sin(turn) * low * (0.05 + 0.45 * whip);
        }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        ${GLSL}
        ${REACT}
        uniform float uExcite; uniform float uEdge;
        centroid varying vec4 vSurf; varying float vKind; centroid varying vec3 vAt; centroid varying float vWait; centroid varying float vWave; flat varying int vEnd;
        ${dotted}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Rough parts are worn: blotches, grain, and shade near the ground.
        if (vSurf.x > 0.85) diffuseColor.rgb *= (0.74 + 0.34 * noise(vAt.xy * 1.3 + vAt.z) + 0.2 * noise(vAt.xy * 9.0 + vAt.z * 9.0)) * (0.7 + 0.3 * smoothstep(0.0, 2.5, vAt.y));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', `
        {
          vec3 team = goalColor(vEnd, vWait);
          float near = uNear[vEnd], show = showing(vEnd), since = uAge[vEnd] - vWait;
          float beat = pulse(uRun[vEnd] - vSurf.w, 4.0);
          // A flash as the show passes, then a long glow.
          float lit = since > 0.0 ? 2.6 * exp(-since * 5.0) + 1.5 * show : 0.0;
          float calm = 0.62 + 0.55 * beat * (1.0 + 1.6 * near) + 0.7 * near + 0.4 * uExcite;
          if (${is('edge')}) totalEmissiveRadiance += team * uEdge * (1.0 + 0.35 * near + 0.8 * show);
          else if (${is('carved')}) totalEmissiveRadiance += team * vSurf.z * (calm + lit);
          else if (${is('race')}) totalEmissiveRadiance += team * vSurf.z * (calm + (since > 0.0 ? 3.4 * show * pulse(since * ${LAPS.toFixed(1)} + 0.25, 5.0) : 0.0));
          else if (${is('cloth')}) totalEmissiveRadiance += team * vSurf.z * (0.8 + 0.5 * vWave + 0.25 * near);
          else if (${is('display')}) totalEmissiveRadiance += team * vSurf.z * display(vAt.xy, vEnd) * (1.0 + 0.5 * near);
          else if (${is('ice')}) {
            float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
            rim *= rim;
            // Planes inside the crystal catch the light here and there.
            float veil = noise(vec2(vAt.x * 5.0 + vAt.z * 3.0 + vSurf.w * 40.0, vAt.y * 0.9)) * noise(vAt.xy * 2.3 + vSurf.w * 17.0);
            totalEmissiveRadiance += team * (vSurf.z * (0.55 + 0.9 * veil) * (calm + lit) + (rim * 0.30 + veil * 0.16) * (1.0 + lit));
            totalEmissiveRadiance += vec3(0.66, 0.74, 0.82) * (rim * 0.20 + veil * 0.05 + 0.015);
          }
        }`);
  };
  return m;
}

/** Flames that always face the camera. They shoot up after a goal. */
function fire(shared: Shared, reactions: Reactions): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(FIRES.flat().flatMap((_, i) => (i % 3 ? [] : [0, 1, 2, 3].flatMap(() => [...FIRES[i / 3]]))), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(FIRES.flatMap(() => [0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex(FIRES.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => k + i * 4)));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...shared, ...reactions }, ...GLOWING, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${REACT}
      varying vec2 vUv; varying float vSeed; flat varying int vEnd;
      void main() {
        vEnd = goalEnd(modelMatrix); vUv = uv; vSeed = position.x;
        vec4 root = modelMatrix * vec4(position, 1.0);
        vec2 to = cameraPosition.xz - root.xz;
        vec3 right = normalize(vec3(to.y, 0.0, -to.x) + vec3(1e-4, 0.0, 0.0));
        // They shoot up twice when the show reaches them.
        float since = uAge[vEnd] - ${FIRE_WAIT.toFixed(2)};
        float show = since > 0.0 && uAge[vEnd] < 50.0 ? (1.0 - exp(-since * 16.0)) * exp(-since * 1.7) + 0.7 * smoothstep(${(FIRE_AGAIN - 0.05).toFixed(2)}, ${(FIRE_AGAIN + 0.1).toFixed(2)}, since) * exp(-max(since - ${(FIRE_AGAIN + 0.1).toFixed(2)}, 0.0) * 2.6) : 0.0;
        root.xyz += right * (uv.x - 0.5) * (2.5 + 0.4 * uNear[vEnd] + 2.4 * show) + vec3(0.0, uv.y * (2.7 + 1.1 * uNear[vEnd] + 7.5 * show), 0.0);
        gl_Position = projectionMatrix * viewMatrix * root;
      }`,
    fragmentShader: /* glsl */ `${GLSL}${GLOW}
      ${REACT}
      varying vec2 vUv; varying float vSeed; flat varying int vEnd;
      void main() {
        vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y);
        float t = uTime + uRun[vEnd] * 0.8;
        // Two sheets of noise rise through each other and tear the flame into tongues.
        float n = noise(vec2(p.x * 2.6 + vSeed, p.y * 2.6 - t * 2.7)) * 0.62 + noise(vec2(p.x * 5.5 - vSeed, p.y * 5.0 - t * 4.3)) * 0.38;
        float x = p.x + (n - 0.5) * 0.9 * p.y;
        float wide = 0.62 * pow(max(1.0 - p.y, 0.0), 0.7) * smoothstep(-0.18, 0.16, p.y);
        float body = clamp(1.0 - abs(x) / (wide + 0.001), 0.0, 1.0) * smoothstep(0.0, 0.3, n + 0.55 - p.y * 0.75);
        vec3 team = goalColor(vEnd, ${FIRE_WAIT.toFixed(2)});
        vec3 hot = mix(team, vec3(1.0, 0.92, 0.78), 0.62);
        gl_FragColor = glowing(team * smoothstep(0.0, 0.5, body) * 1.5 + hot * pow(body, 2.5) * (1.0 - p.y * 0.8) * 1.7);
      }`,
  }));
  mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, FIRES[0][1] + 2, 1), 16);
  return mesh;
}

/** Both goals in the shape of every arena. All are built at the start, and one is shown. */
export class Goals {
  readonly group = new THREE.Group();
  private readonly reactions: GoalReactions;
  /** What stands at each end, Blue's first. */
  private readonly ends: THREE.Group[] = [];
  private readonly edge = { value: 0 };
  private readonly inside = { value: 0 };
  /** What only one arena shows. */
  private readonly parts: { mesh: THREE.Object3D; arena: ArenaId }[] = [];
  private shown: ArenaId = 'neon';
  private warm = 0;

  constructor(shared: Shared, field: Field) {
    this.reactions = new GoalReactions(field);
    const { uniforms } = this.reactions;
    const solid = solidMaterial(shared, uniforms, this.edge);
    const inside = insideMaterial(shared, uniforms, this.inside);
    const edge = mouthEdge();
    const room = insideShape();
    const shapes: Record<ArenaId, THREE.BufferGeometry> = { neon: neonGate(), daylight: stadiumGoal(), dunes: sunGate(), aurora: iceCrown() };
    for (const end of [-1, 1]) {
      const at = new THREE.Group();
      this.ends.push(at);
      if (end < 0) at.rotation.y = Math.PI;
      this.group.add(at);
      const only = (arena: ArenaId, mesh: THREE.Mesh) => { at.add(mesh); this.parts.push({ mesh, arena }); };
      at.add(new THREE.Mesh(edge, solid), new THREE.Mesh(room, inside));
      for (const id of Object.keys(shapes) as ArenaId[]) only(id, new THREE.Mesh(shapes[id], solid));
      only('dunes', fire(shared, uniforms));
    }
    // The first frame draws everything, wherever it is, so that no shader has to be built during play.
    this.group.traverse((o) => { o.frustumCulled = false; });
    this.move(field);
  }

  /** Put the goals at the ends of an arena of another size. */
  move(field: Field): void {
    this.reactions.field = field;
    this.ends.forEach((at, i) => { at.position.z = (i ? 1 : -1) * field.halfLength; });
  }

  show(id: ArenaId): void {
    this.shown = id;
    this.edge.value = EDGE_GLOW[id];
    this.inside.value = INSIDES[id];
    if (this.warm > 1) for (const { mesh, arena } of this.parts) mesh.visible = arena === id;
  }

  update(dt: number, ball: Frame['ball']): void {
    if (this.warm < 2 && ++this.warm === 2) {
      this.group.traverse((o) => { o.frustumCulled = true; });
      this.show(this.shown);
    }
    this.reactions.update(dt, ball);
  }

  score(pos: Vec3, color: THREE.Color): void { this.reactions.score(pos, color); }

  calm(): void { this.reactions.calm(); }

  /** Where sparks or snow fly during the show at the end where `pos` is, and after how many seconds. */
  loose(pos: Vec3): { what: 'sparks' | 'snow'; at: Vec3; wait: number }[] {
    const end = Math.sign(pos.z) || 1;
    const place = ([x, y, z]: P3) => v3(x * end, y, end * (this.reactions.field.halfLength + z));
    if (this.shown === 'aurora') return SNOW.map(({ at, wait }) => ({ what: 'snow', at: place(at), wait }));
    if (this.shown === 'dunes') return FIRES.flatMap((at) => [0, FIRE_AGAIN].map((more) => ({ what: 'sparks' as const, at: place(at), wait: FIRE_WAIT + 0.05 + more })));
    return [];
  }
}
