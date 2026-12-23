import * as THREE from 'three';
import type { ArenaId } from '../../arenas';
import type { Frame } from '../../replay/frame';
import { ARENA } from '../../sim/constants';
import { type Vec3, v3 } from '../../sim/math';
import { GLSL } from '../palette';
import { GLOW, GLOWING } from '../theme';
import { insideMaterial, insideShape } from './inside';
import { mouthEdge } from './parts';
import { GoalReactions, REACT, type Reactions } from './reactions';
import { DISC_Y, FIRES, sunGate } from './sungate';

const { halfLength: L } = ARENA;
type Shared = Record<string, THREE.IUniform>;

/** How bright the edge of the mouth is. */
const EDGE_GLOW: Record<ArenaId, number> = { neon: 3.4, daylight: 3.4, dunes: 1.7, aurora: 3.4 };
/** Meters per second at which the show climbs a goal. */
const CLIMB = 13;

/** One material for the solid parts of all goals. What each part is made of is stored in the shape. */
function solidMaterial(shared: Shared, reactions: Reactions, edge: THREE.IUniform<number>): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, reactions, { uExcite: shared.uExcite, uEdge: edge });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        ${REACT}
        uniform float uTurn[2];
        attribute vec4 aSurf; attribute vec2 aKind;
        centroid varying vec4 vSurf; varying float vKind; centroid varying vec3 vAt; flat varying int vEnd;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSurf = aSurf; vKind = aKind.x; vAt = position; vEnd = goalEnd(modelMatrix);
        if (aKind.y != 0.0) {
          float a = uTurn[vEnd] * aKind.y;
          vec2 r = transformed.xy - vec2(0.0, ${DISC_Y.toFixed(3)});
          transformed.xy = vec2(0.0, ${DISC_Y.toFixed(3)}) + vec2(r.x * cos(a) - r.y * sin(a), r.x * sin(a) + r.y * cos(a));
        }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        ${GLSL}
        ${REACT}
        uniform float uExcite; uniform float uEdge;
        centroid varying vec4 vSurf; varying float vKind; centroid varying vec3 vAt; flat varying int vEnd;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Rough parts are worn: blotches, grain, and shade near the ground.
        if (vSurf.x > 0.85) diffuseColor.rgb *= (0.74 + 0.34 * noise(vAt.xy * 1.3 + vAt.z) + 0.2 * noise(vAt.xy * 9.0 + vAt.z * 9.0)) * (0.7 + 0.3 * smoothstep(0.0, 2.5, vAt.y));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', `
        if (vKind > 1.5) {
          totalEmissiveRadiance += goalColor(vEnd, 0.0) * uEdge * (1.0 + 0.35 * uNear[vEnd] + 0.8 * showing(vEnd));
        } else if (vKind > 0.5) {
          float wait = vAt.y / ${CLIMB.toFixed(1)};
          float beat = pulse(uRun[vEnd] - vSurf.w, 4.0);
          // The show climbs from the ground: a flash as it passes, then a long glow.
          float since = uAge[vEnd] - wait;
          float lit = since > 0.0 ? 2.6 * exp(-since * 5.0) + 1.5 * showing(vEnd) : 0.0;
          totalEmissiveRadiance += goalColor(vEnd, wait) * vSurf.z * (0.62 + 0.55 * beat * (1.0 + 1.6 * uNear[vEnd]) + 0.7 * uNear[vEnd] + lit + 0.4 * uExcite);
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
        float since = uAge[vEnd] - ${(FIRES[0][1] / CLIMB).toFixed(2)};
        float show = since > 0.0 && uAge[vEnd] < 50.0 ? (1.0 - exp(-since * 16.0)) * exp(-since * 1.7) + 0.7 * smoothstep(0.75, 0.9, since) * exp(-max(since - 0.9, 0.0) * 2.6) : 0.0;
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
        vec3 team = goalColor(vEnd, ${(FIRES[0][1] / CLIMB).toFixed(2)});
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
  private readonly reactions = new GoalReactions();
  private readonly edge = { value: 0 };
  /** What only some arenas show. */
  private readonly parts: { mesh: THREE.Object3D; arenas: readonly ArenaId[] }[] = [];
  private shown: ArenaId = 'neon';
  private warm = 0;

  /** `old` are goals that have not been renewed yet. */
  constructor(shared: Shared, old: THREE.Object3D[]) {
    const { uniforms } = this.reactions;
    const solid = solidMaterial(shared, uniforms, this.edge);
    const shapes = { edge: mouthEdge(), sunGate: sunGate(), inside: insideShape() };
    const cloth = insideMaterial(shared, uniforms);
    for (const end of [-1, 1]) {
      const at = new THREE.Group();
      at.position.z = end * L;
      if (end < 0) at.rotation.y = Math.PI;
      this.group.add(at);
      const add = (mesh: THREE.Mesh, arenas?: readonly ArenaId[]) => { at.add(mesh); if (arenas) this.parts.push({ mesh, arenas }); };
      add(new THREE.Mesh(shapes.edge, solid));
      add(new THREE.Mesh(shapes.sunGate, solid), ['dunes']);
      add(new THREE.Mesh(shapes.inside, cloth), ['dunes']);
      add(fire(shared, uniforms), ['dunes']);
    }
    for (const mesh of old) { this.group.add(mesh); this.parts.push({ mesh, arenas: ['neon', 'daylight', 'aurora'] }); }
    // The first frame draws everything, wherever it is, so that no shader has to be built during play.
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  show(id: ArenaId): void {
    this.shown = id;
    this.edge.value = EDGE_GLOW[id];
    if (this.warm > 1) for (const { mesh, arenas } of this.parts) mesh.visible = arenas.includes(id);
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

  /** Where fires burn at the end where `pos` is, in the arena shown. */
  fires(pos: Vec3): Vec3[] {
    const end = Math.sign(pos.z) || 1;
    return this.shown === 'dunes' ? FIRES.map(([x, y, z]) => v3(x * end, y, end * (L + z))) : [];
  }
}
