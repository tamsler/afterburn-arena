import * as THREE from 'three';
import { floorCurve, outlinePoints } from '../sim/arena';
import { ARENA } from '../sim/constants';
import { createPads } from '../sim/pads';
import type { Team } from '../sim/types';
import type { Frame } from '../replay/frame';
import { Goals } from './goals/goals';
import { GLSL, TEAM_COLOR } from './palette';
import { GLOW, GLOWING, theme } from './theme';

const { height: H, curve: R, halfLength: L, goalHalfWidth: GW, goalHeight: GH, goalDepth: GD } = ARENA;
export const MAX_GLOWS = 8;
/** Nets and pads darken what is behind them on bright ground, so they come before flames and other lights that may be in front. */
const BACKING = -0.5;

export interface ArenaOptions { crowd: number }

/** The field, its walls and goals, and the stadium round it. */
export class ArenaView {
  readonly group = new THREE.Group();
  /** Uniforms shared by every arena shader. */
  readonly shared = {
    ...theme,
    uTime: { value: 0 },
    uBlue: { value: TEAM_COLOR[0] },
    uOrange: { value: TEAM_COLOR[1] },
    /** Crowd and light excitement from 0 to 1. */
    uExcite: { value: 0 },
    uFlash: { value: new THREE.Color(0, 0, 0) },
  };
  /** Colored light pools on the floor: position in xyz, radius in w. */
  readonly glows = {
    uGlowPos: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector4(0, -99, 0, 1)) },
    uGlowColor: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Color(0, 0, 0)) },
    /** Things that darken the floor below them: position in xyz, radius in w. */
    uShade: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, -99, 0, 1)) },
  };
  private readonly impact = {
    uHit: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -10)) },
    uHitPower: { value: [0, 0, 0, 0] },
  };
  private hitIndex = 0;
  readonly goals: Goals;
  private crowd: THREE.InstancedMesh | null = null;
  /** Kept when the size of the crowd changes. */
  private readonly crowdMaterial = this.buildCrowdMaterial();
  private readonly pads = createPads();
  private readonly padPlates: THREE.InstancedMesh[] = [];
  private readonly orbs: THREE.InstancedMesh;
  private readonly orbShells: THREE.InstancedMesh;
  private readonly largePads: number[] = [];
  private readonly padLevel: number[];
  private readonly beams: THREE.Mesh[] = [];

  constructor(options: ArenaOptions) {
    this.padLevel = this.pads.map(() => 1);
    this.group.add(this.floor(), this.walls(), this.ceilingGrid(), this.sky());
    this.goals = new Goals(this.shared, [this.goal(-1), this.goal(1)]);
    this.group.add(this.goals.group);
    this.stands();
    this.lightRig();
    this.buildPads();
    const gem = new THREE.IcosahedronGeometry(0.42, 1);
    const shell = new THREE.IcosahedronGeometry(0.68, 1);
    const n = this.largePads.length;
    this.orbs = new THREE.InstancedMesh(gem, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.35) }), n);
    this.orbShells = new THREE.InstancedMesh(shell, new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.2, 0.6, 0.08), wireframe: true, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }), n);
    this.orbs.frustumCulled = this.orbShells.frustumCulled = false;
    this.group.add(this.orbs, this.orbShells);
    this.setCrowd(options.crowd);
  }

  private material(p: {
    vertex?: string; fragment: string; uniforms?: Record<string, THREE.IUniform>; additive?: boolean;
    /** The fragment writes `glowing`. */
    glowing?: boolean;
    transparent?: boolean; side?: THREE.Side;
  }): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...this.shared, ...p.uniforms },
      vertexShader: p.vertex ?? /* glsl */ `
        varying vec3 vPos; varying vec2 vUv; varying vec3 vView;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vPos = w.xyz; vUv = uv; vView = cameraPosition - w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `${GLSL}${GLOW}\nuniform float uExcite; uniform vec3 uFlash;\nvarying vec3 vPos; varying vec2 vUv; varying vec3 vView;\n${p.fragment}`,
      transparent: p.transparent ?? p.additive ?? false,
      depthWrite: !(p.transparent ?? p.additive ?? false),
      blending: p.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: p.side ?? THREE.FrontSide,
      ...(p.glowing ? GLOWING : {}),
    });
  }

  private floor(): THREE.Object3D {
    const shape = new THREE.Shape(outlinePoints(2).map((p) => new THREE.Vector2(p.x, -p.z)));
    const main = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
    const material = this.material({
      uniforms: this.glows,
      fragment: /* glsl */ `
        uniform vec4 uGlowPos[${MAX_GLOWS}];
        uniform vec3 uGlowColor[${MAX_GLOWS}];
        uniform vec4 uShade[5];
        uniform vec3 uGroundA; uniform vec3 uGroundB; uniform vec3 uLine;
        uniform float uGroundTeam; uniform float uRipple; uniform float uSeam; uniform float uPool; uniform float uLineTeam;
        void main() {
          vec2 p = vPos.xz;
          vec3 team = teamAt(p.y);
          float dist = length(vView);
          float far = 1.0 - smoothstep(25.0, 95.0, dist);

          // Mown bands or ripples, with fine texture close to the camera.
          float band = step(0.5, fract(p.y / 12.75 + 0.25));
          if (uRipple > 0.0) {
            float drift = noise(p * 0.09) * 9.0 + noise(p * 0.4) * 2.2;
            float crest = 1.0 - abs(sin((p.y + p.x * 0.35) * 2.6 + drift));
            float fine = (crest * crest - 0.35) * (1.0 - smoothstep(12.0, 42.0, dist));
            band = mix(band, clamp(0.5 + 0.36 * sin(p.y * 0.42 + p.x * 0.17 + drift * 0.7) + 0.5 * fine, 0.0, 1.0), uRipple);
          }
          float grain = noise(p * 26.0) * 0.6 + noise(p * 60.0) * 0.4;
          vec3 c = mix(uGroundA, uGroundB, band);
          c *= 0.72 + 0.56 * grain * far + 0.28 * (1.0 - far);
          c += team * uGroundTeam * (0.006 + 0.026 * smoothstep(10.0, 52.0, abs(p.y)));

          // Hexagon seams that carry a slow pulse from the middle to both ends.
          float e = hexEdge(p / 3.4);
          float seam = 1.0 - smoothstep(0.012, 0.012 + fwidth(p.x) * 0.6 + 0.012, e);
          float pulse = smoothstep(0.93, 1.0, sin(abs(p.y) * 0.14 - uTime * 1.6));
          c = shine(c, team * uSeam * seam * far * (0.05 + 0.3 * pulse));

          // Field markings.
          float r = length(p);
          float m = line(p.y, 0.09) * step(abs(p.x), 38.5);
          m += line(r - 10.0, 0.09) + (1.0 - smoothstep(0.5, 0.56, r));
          vec2 box = abs(vec2(p.x, abs(p.y) - ${L.toFixed(1)}));
          float area = max(box.x - 18.0, box.y - 14.0);
          m += line(area, 0.08) * step(abs(p.y), ${L.toFixed(1)});
          m += line(max(box.x - 11.5, box.y - 6.0), 0.06) * step(abs(p.y), ${L.toFixed(1)});
          vec3 lineColor = mix(uLine, team * 1.6, smoothstep(2.0, 12.0, abs(p.y)) * uLineTeam);
          m = clamp(m, 0.0, 1.0) * 0.95;
          c = c * (1.0 - uCover * m) + lineColor * m;
          float goalLine = line(abs(p.y) - ${L.toFixed(1)}, 0.12) * step(abs(p.x), ${GW.toFixed(1)});
          c = shine(c, team * goalLine * 2.6);

          // Shadows, then colored light from boosts, cars and explosions.
          for (int i = 0; i < 5; i++) {
            float h = max(uShade[i].y, 0.0);
            float rad = uShade[i].w * (1.0 + h * 0.09);
            float k = 1.0 - smoothstep(rad * 0.35, rad, distance(p, uShade[i].xz));
            c *= 1.0 - k * 0.82 / (1.0 + h * 0.16);
          }
          for (int i = 0; i < ${MAX_GLOWS}; i++) {
            float d = distance(vPos, uGlowPos[i].xyz) / uGlowPos[i].w;
            c += uPool * uGlowColor[i] * (0.35 + 0.65 * grain) / (1.0 + 7.0 * d * d) * smoothstep(1.6, 0.2, d);
          }
          c += uFlash * 0.10;
          // Grazing sheen from the stadium lights.
          float graze = pow(1.0 - clamp(normalize(vView).y, 0.0, 1.0), 5.0);
          c += team * graze * 0.05;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const group = new THREE.Group();
    group.add(new THREE.Mesh(main, material));
    for (const end of [-1, 1]) {
      const g = new THREE.PlaneGeometry(GW * 2, GD).rotateX(-Math.PI / 2).translate(0, 0, end * (L + GD / 2));
      group.add(new THREE.Mesh(g, material));
    }
    return group;
  }

  /** Walls with their curves at floor and ceiling, swept round the outline. */
  private walls(): THREE.Object3D {
    const outline = outlinePoints(1.2);
    const profile: ((x: number, z: number) => { inset: number; y: number })[] = [];
    const arc = 7;
    for (let i = 0; i <= arc; i++) {
      const a = (i / arc) * (Math.PI / 2);
      profile.push((x, z) => { const r = floorCurve(x, z); return { inset: r * (1 - Math.sin(a)), y: r * (1 - Math.cos(a)) }; });
    }
    for (const y of [GH, 9.5, 12.5]) profile.push(() => ({ inset: 0, y }));
    for (let i = 0; i <= arc; i++) {
      const a = (i / arc) * (Math.PI / 2);
      profile.push(() => ({ inset: R * (1 - Math.cos(a)), y: H - R + R * Math.sin(a) }));
    }
    const positions: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    let along = 0;
    const cols = outline.length + 1;
    for (let i = 0; i < cols; i++) {
      const p = outline[i % outline.length];
      if (i > 0) { const q = outline[i - 1]; along += Math.hypot(p.x - q.x, p.z - q.z); }
      let up = 0;
      let prev: { inset: number; y: number } | null = null;
      for (const f of profile) {
        const { inset, y } = f(p.x, p.z);
        if (prev) up += Math.hypot(inset - prev.inset, y - prev.y);
        prev = { inset, y };
        positions.push(p.x + p.nx * inset, y, p.z + p.nz * inset);
        uvs.push(along, up);
      }
    }
    const rows = profile.length;
    for (let i = 0; i < cols - 1; i++) for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j;
      index.push(a, a + rows, a + 1, a + 1, a + rows, a + rows + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    const material = this.material({
      transparent: true, side: THREE.DoubleSide, uniforms: this.impact,
      fragment: /* glsl */ `
        uniform vec4 uHit[4];
        uniform float uHitPower[4];
        uniform vec3 uGlass; uniform float uGlassAlpha;
        void main() {
          if (abs(vPos.x) < ${GW.toFixed(2)} && vPos.y < ${GH.toFixed(2)} && abs(vPos.z) > ${(L - 0.4).toFixed(2)}) discard;
          vec3 team = teamAt(vPos.z);
          float low = 1.0 - smoothstep(0.0, 5.0, vPos.y);
          float high = smoothstep(${(H - 5).toFixed(1)}, ${H.toFixed(1)}, vPos.y);
          float e = hexEdge(vUv / 2.1);
          float hex = 1.0 - smoothstep(0.015, 0.02 + fwidth(vUv.x) * 0.7, e);
          float close = 1.0 - smoothstep(14.0, 60.0, length(vView));
          // The glass is clear around the goals, so that they can be seen behind it.
          float clearing = step(${(L - 4).toFixed(1)}, abs(vPos.z)) * (1.0 - smoothstep(12.5, 15.5, abs(vPos.x))) * (1.0 - smoothstep(10.5, 14.0, vPos.y));
          low *= 1.0 - 0.9 * clearing;
          hex *= 1.0 - 0.85 * clearing;

          float glow = hex * (0.05 + 0.24 * low + 0.10 * high) * (0.3 + 0.7 * close);
          // A bright rail where the wall leaves the floor curve and where it meets the ceiling.
          float rail = line(vPos.y - 4.0, 0.045) * 0.9 + line(vPos.y - ${(H - R).toFixed(1)}, 0.05) * 0.7;
          rail *= 0.65 + 0.35 * sin(vUv.x * 0.35 - uTime * 2.2);
          rail *= 1.0 - clearing;
          vec3 c = team * (glow + rail * 1.5);

          // Rings spreading from where the ball struck.
          float ring = 0.0;
          for (int i = 0; i < 4; i++) {
            float age = uTime - uHit[i].w;
            if (age < 0.0 || age > 1.2) continue;
            float d = distance(vPos, uHit[i].xyz);
            float wave = 1.0 - smoothstep(0.0, 1.3, abs(d - age * 15.0));
            float spot = exp(-d * d * 0.22) * exp(-age * 5.0);
            ring += (wave * (0.25 + 1.6 * hex) + spot * 1.4) * uHitPower[i] * (1.0 - age / 1.2);
          }
          vec3 struck = mix(team, vec3(1.0), 0.35) * ring;
          c += struck;
          c += uFlash * (0.02 + hex * 0.12);
          float alpha = (0.10 + 0.55 * low * low + 0.16 * high) * uGlassAlpha;
          c += uGlass * alpha;
          gl_FragColor = vec4(c, max(alpha, covering(struck)));
        }`,
    });
    // Blend as "add light, then dim what is behind", so lines glow and the panel stays glassy.
    material.blending = THREE.CustomBlending;
    material.blendSrc = THREE.OneFactor;
    material.blendDst = THREE.OneMinusSrcAlphaFactor;
    const mesh = new THREE.Mesh(g, material);
    mesh.renderOrder = 2;
    return mesh;
  }

  private ceilingGrid(): THREE.Object3D {
    const shape = new THREE.Shape(outlinePoints(2).map((p) => new THREE.Vector2(p.x + p.nx * R, p.z + p.nz * R)));
    const g = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2).translate(0, H, 0);
    const mesh = new THREE.Mesh(g, this.material({
      additive: true, side: THREE.DoubleSide,
      fragment: /* glsl */ `
        uniform float uCeiling;
        void main() {
          vec3 team = teamAt(vPos.z);
          float e = hexEdge(vPos.xz / 4.2);
          float hex = 1.0 - smoothstep(0.01, 0.02 + fwidth(vPos.x) * 0.3, e);
          float close = 1.0 - smoothstep(10.0, 55.0, length(vView));
          gl_FragColor = vec4(uCeiling * team * hex * (0.03 + 0.18 * close) + uFlash * hex * 0.05, 1.0);
        }`,
    }));
    mesh.renderOrder = 1;
    return mesh;
  }

  private goal(end: 1 | -1): THREE.Object3D {
    const group = new THREE.Group();
    const team: Team = end === -1 ? 0 : 1;
    const color = TEAM_COLOR[team];
    const net = this.material({
      glowing: true, side: THREE.DoubleSide, uniforms: { uColor: { value: color } },
      fragment: /* glsl */ `
        uniform vec3 uColor;
        void main() {
          float g = max(gridLine(vUv.x, 0.55, 0.022), gridLine(vUv.y, 0.55, 0.022));
          float depth = smoothstep(${L.toFixed(1)}, ${(L + GD).toFixed(1)}, abs(vPos.z));
          float scan = smoothstep(0.75, 1.0, sin(vPos.y * 1.6 - uTime * 2.5));
          vec3 c = uColor * (g * (0.55 + 0.5 * scan) + 0.05 + 0.06 * depth);
          // Between its strings a net has to darken a bright background too, or its color would not be seen.
          vec4 lit = glowing(c * (1.0 + uExcite * 1.5) + uFlash * g * 0.3);
          gl_FragColor = vec4(lit.rgb, max(lit.a, uCover * 0.72));
        }`,
    });
    const panel = (w: number, h: number, place: (m: THREE.Mesh) => void) => {
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
      const m = new THREE.Mesh(g, net);
      place(m);
      m.renderOrder = BACKING;
      group.add(m);
    };
    const mid = end * (L + GD / 2);
    panel(GW * 2, GH, (m) => m.position.set(0, GH / 2, end * (L + GD)));
    for (const sx of [-1, 1]) panel(GD, GH, (m) => { m.position.set(sx * GW, GH / 2, mid); m.rotation.y = Math.PI / 2; });
    panel(GW * 2, GD, (m) => { m.position.set(0, GH, mid); m.rotation.x = Math.PI / 2; });

    // Frame behind the lit edge of the mouth.
    const casing = new THREE.MeshStandardMaterial({ color: 0x10141c, metalness: 0.9, roughness: 0.35 });
    const bar = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      group.add(mesh);
    };
    const z = end * (L + 0.05);
    for (const sx of [-1, 1]) {
      bar(0.5, GH + 0.7, 0.4, sx * (GW + 0.45), (GH + 0.7) / 2, z + end * 0.3, casing);
    }
    bar(GW * 2 + 1.4, 0.5, 0.4, 0, GH + 0.5, z + end * 0.3, casing);
    return group;
  }

  /** Banked seating with light strips, a barrier with a moving LED ribbon, and a roof ring. */
  private stands(): void {
    const outline = outlinePoints(2.4);
    const sweep = (profile: [number, number][], material: THREE.Material) => {
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      let along = 0;
      const n = outline.length + 1;
      for (let i = 0; i < n; i++) {
        const p = outline[i % outline.length];
        if (i > 0) { const q = outline[i - 1]; along += Math.hypot(p.x - q.x, p.z - q.z); }
        profile.forEach(([out, y], k) => {
          pos.push(p.x - p.nx * out, y, p.z - p.nz * out);
          uv.push(along, k / (profile.length - 1));
        });
      }
      const rows = profile.length;
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j;
        idx.push(a, a + rows, a + 1, a + 1, a + rows, a + rows + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, material);
      this.group.add(mesh);
    };

    // Barrier between the glass and the seats, open where the goals are.
    sweep([[1.6, 0], [1.6, 7.6]], this.material({
      side: THREE.DoubleSide,
      fragment: /* glsl */ `
        uniform vec3 uBarrier; uniform float uStandTeam;
        void main() {
          if (abs(vPos.x) < ${(GW + 1).toFixed(1)} && abs(vPos.z) > ${L.toFixed(1)}) discard;
          vec3 team = teamAt(vPos.z);
          vec3 c = uBarrier + team * uStandTeam;
          // LED ribbon with moving chevrons.
          float y = (vPos.y - 5.6) / 1.5;
          if (y > 0.0 && y < 1.0) {
            float v = fract(vUv.x * 0.16 - uTime * (0.25 + uExcite * 1.3) + abs(y - 0.5) * 0.55);
            float chevron = smoothstep(0.0, 0.06, v) - smoothstep(0.34, 0.40, v);
            vec2 cell = abs(fract(vPos.y * vec2(5.0) + vec2(vUv.x * 5.0, 0.0)) - 0.5);
            float led = smoothstep(0.5, 0.25, max(cell.x, cell.y));
            c = shine(c, team * (0.12 + chevron * 1.35) * (0.45 + 0.55 * led) * (1.0 + uExcite));
          }
          c = shine(c, team * line(vPos.y - 5.4, 0.05) * 1.6 + team * line(vPos.y - 7.3, 0.05) * 1.6);
          c += team * 0.05 * smoothstep(5.0, 0.0, vPos.y);
          gl_FragColor = vec4(c + uFlash * 0.02, 1.0);
        }`,
    }));

    const seats: [number, number][] = [];
    for (let i = 0; i <= ROWS; i++) {
      const [out, y] = rowAt(i);
      seats.push([out, y], [out + ROW_DEPTH, y]);
    }
    sweep(seats, this.material({
      side: THREE.DoubleSide,
      fragment: /* glsl */ `
        uniform vec3 uSeats; uniform float uStandTeam; uniform float uSun;
        void main() {
          vec3 team = teamAt(vPos.z);
          float aisle = gridLine(vUv.x, 14.0, 0.35);
          vec3 c = uSeats + team * (0.012 + uStandTeam);
          c = shine(c, team * aisle * 0.16);
          // The roof keeps the sun off the upper rows.
          c *= 1.0 - uSun * 0.5 * smoothstep(17.0, 25.0, vPos.y);
          float tier = line(vPos.y - 17.9, 0.13);
          c = shine(c, team * tier * 1.8 * (0.8 + 0.2 * sin(uTime * 2.0 + vUv.x * 0.2)));
          gl_FragColor = vec4(c + uFlash * 0.03, 1.0);
        }`,
    }));

    // Roof edge: a bright ring with panels leaning over the crowd.
    sweep([[25, 31], [13, 35.5], [12.4, 34.9]], this.material({
      side: THREE.DoubleSide,
      fragment: /* glsl */ `
        uniform vec3 uRoof; uniform float uLamps;
        void main() {
          vec3 team = teamAt(vPos.z);
          float rib = gridLine(vUv.x, 5.0, 0.10);
          float edge = smoothstep(0.42, 0.52, vUv.y);
          vec3 c = shine(uRoof, team * rib * 0.35);
          float lamp = smoothstep(0.2, 0.0, abs(fract(vUv.x / 5.0) - 0.5) - 0.28);
          c += mix(vec3(0.85, 0.93, 1.0), team, 0.35) * edge * lamp * uLamps * (2.4 + 3.0 * uExcite);
          gl_FragColor = vec4(c + uFlash * edge, 1.0);
        }`,
    }));
  }

  private buildCrowdMaterial(): THREE.ShaderMaterial {
    const material = this.material({
      vertex: /* glsl */ `
        uniform float uTime; uniform float uExcite;
        varying vec3 vPos; varying vec3 vTint; varying float vShade; varying float vPhase;
        float h1(float n) { return fract(sin(n * 91.345) * 47453.545); }
        void main() {
          float id = float(gl_InstanceID);
          float a = h1(id), b = h1(id + 7.0);
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          float lively = 0.05 + 0.10 * step(0.75, b) + uExcite * (0.35 + 0.45 * b);
          float wave = max(0.0, sin(uTime * 1.1 - atan(w.z, w.x) * 2.0));
          w.y += abs(sin(uTime * (4.0 + 4.0 * a) + a * 40.0)) * lively + pow(wave, 12.0) * 0.45;
          vPos = w.xyz; vPhase = a; vShade = 0.4 + 0.6 * clamp(position.y, 0.0, 1.0);
          vTint = vec3(b, a, h1(id + 3.0));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragment: '',
    });
    material.fragmentShader = `${GLSL}
      uniform float uExcite; uniform vec3 uFlash; uniform float uCrowd; uniform float uLamps; uniform float uSun;
      varying vec3 vPos; varying vec3 vTint; varying float vShade; varying float vPhase;
      void main() {
        vec3 team = teamAt(vPos.z);
        vec3 shirt = mix(team * 0.55, vec3(0.32, 0.34, 0.42) * vTint, step(0.72, vTint.x));
        vec3 c = uCrowd * shirt * (0.10 + 0.20 * vTint.y) * vShade * (1.0 - uSun * 0.5 * smoothstep(17.0, 25.0, vPos.y));
        // Glow sticks and camera flashes.
        c += team * step(0.93, vTint.z) * smoothstep(0.75, 1.0, vShade) * 2.2 * uLamps;
        float t = uTime * 0.7 + vPhase * 60.0;
        float flash = step(0.996 - uExcite * 0.02, hash(vec2(floor(t * 3.0), vPhase * 97.0)));
        c += vec3(1.0, 0.97, 0.9) * flash * 3.0 * smoothstep(0.9, 1.0, vShade);
        gl_FragColor = vec4(c + uFlash * 0.12 * vShade, 1.0);
      }`;
    return material;
  }

  /** Fill the seats. Each spectator is an instance that bobs in the vertex shader. */
  setCrowd(count: number): void {
    if (this.crowd) {
      this.group.remove(this.crowd);
      this.crowd.geometry.dispose();
      this.crowd.dispose();
      this.crowd = null;
    }
    if (count <= 0) return;
    const outline = outlinePoints(1);
    const body = new THREE.CylinderGeometry(0.2, 0.3, 0.85, 5).translate(0, 0.42, 0).toNonIndexed();
    const head = new THREE.IcosahedronGeometry(0.19, 0).translate(0, 1.02, 0);
    const g = join(body, head);
    const mesh = new THREE.InstancedMesh(g, this.crowdMaterial, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < count; i++) {
      // Low-discrepancy spread, so that any crowd size fills the stands evenly.
      const u = (i * 0.754877666 + 0.5) % 1;
      const row = Math.floor(((i * 0.569840296 + 0.5) % 1) * ROWS);
      const p = outline[Math.floor(u * outline.length)];
      const [out, y] = rowAt(row);
      const o = out + ROW_DEPTH * 0.45;
      const jx = (Math.sin(i * 12.9) * 43758.5) % 0.5;
      q.setFromAxisAngle(up, Math.atan2(p.nx, p.nz));
      m.compose(new THREE.Vector3(p.x - p.nx * o + p.nz * jx, y, p.z - p.nz * o - p.nx * jx), q, one);
      mesh.setMatrixAt(i, m);
    }
    mesh.frustumCulled = false;
    this.crowd = mesh;
    this.group.add(mesh);
  }

  /** Beams of light from the roof that sway, and swing together after a goal. */
  private lightRig(): void {
    const material = this.material({
      additive: true, side: THREE.DoubleSide,
      fragment: /* glsl */ `
        uniform float uBeams;
        void main() {
          float fall = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.8); // multisampling can push the value past its ends
          vec3 team = teamAt(vPos.z);
          vec3 c = mix(vec3(0.6, 0.75, 1.0), team, 0.55) * fall * (0.030 + 0.09 * uExcite);
          gl_FragColor = vec4(uBeams * (c + uFlash * fall * 0.06), 1.0);
        }`,
    });
    // The cone's tip is at the lamp; v runs from 0 at the tip to 1 at the far end.
    const g = new THREE.CylinderGeometry(0.25, 4.6, 46, 20, 1, true).translate(0, -23, 0);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    for (const [x, z] of [[-46, -52], [46, -52], [-46, 52], [46, 52], [-50, -17], [50, -17], [-50, 17], [50, 17]]) {
      const beam = new THREE.Mesh(g, material);
      beam.position.set(x, 34, z);
      beam.renderOrder = 3;
      this.beams.push(beam);
      this.group.add(beam);
    }
  }

  private sky(): THREE.Object3D {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), this.material({
      side: THREE.BackSide,
      fragment: /* glsl */ `
        uniform vec3 uSkyLow; uniform vec3 uSkyHigh; uniform float uSkyCurve;
        uniform float uStars; uniform float uVeil; uniform float uClouds; uniform float uNorthernLights; uniform float uSun;
        void main() {
          vec3 d = normalize(vPos);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 c = mix(uSkyLow, uSkyHigh, pow(h, uSkyCurve));
          float a = atan(d.z, d.x);
          float veil = noise(vec2(a * 3.0 + uTime * 0.02, h * 5.0)) * noise(vec2(a * 7.0 - uTime * 0.03, h * 2.0));
          c += mix(uBlue, vec3(0.5, 0.15, 0.9), noise(vec2(a * 2.0, 3.0))) * veil * uVeil * 0.10 * smoothstep(0.1, 0.4, h) * (1.0 - smoothstep(0.55, 0.9, h));
          vec2 s = vec2(a * 90.0, d.y * 150.0);
          float star = (1.0 - smoothstep(0.75, 0.93, h)) * step(0.9965, hash(floor(s))) * smoothstep(0.5, 0.1, length(fract(s) - 0.5));
          c += uStars * star * (0.5 + 0.5 * sin(uTime * 2.0 + hash(floor(s)) * 100.0)) * 0.9;
          if (uSun > 0.0) c += vec3(0.30, 0.26, 0.18) * uSun * pow(max(0.0, dot(d, normalize(vec3(-30.0, 40.0, -40.0)))), 24.0);
          if (uNorthernLights > 0.0) {
            // Two curtains of rays that wander slowly. Going round on a circle leaves no seam in the noise.
            vec2 way = normalize(d.xz + 1e-4);
            for (int i = 0; i < 2; i++) {
              float k = float(i);
              float foot = 0.30 + 0.20 * k + 0.30 * noise(way * (1.6 + k) + vec2(uTime * 0.012, k * 9.0));
              float up = (h - foot) / (0.34 - 0.08 * k);
              float ray = noise(way * 22.0 + noise(way * 5.0 + uTime * 0.03) * 3.0) * 0.6 + noise(way * 60.0 + uTime * 0.05) * 0.4;
              float patchy = smoothstep(0.25, 0.7, noise(way * 2.3 + vec2(k * 5.0, uTime * 0.02)));
              float lit = smoothstep(-0.10, 0.10, up) * exp(-max(up, 0.0) * 2.2) * (0.30 + 0.70 * ray) * patchy;
              c += uNorthernLights * lit * mix(vec3(0.05, 0.62, 0.30), vec3(0.32, 0.12, 0.62), smoothstep(0.1, 1.1, up)) * (0.75 - 0.25 * k);
            }
          }
          if (uClouds > 0.0) {
            // A flat layer high above, drifting slowly.
            vec2 q = d.xz / (h + 0.22) * 1.5 + vec2(uTime * 0.006, uTime * 0.003);
            float thick = noise(q) * 0.5 + noise(q * 2.1 + 7.0) * 0.26 + noise(q * 4.6 + 3.0) * 0.15 + noise(q * 9.5) * 0.09;
            float cloud = smoothstep(0.50, 0.74, thick);
            vec3 puff = mix(vec3(0.70, 0.73, 0.77), vec3(0.50, 0.55, 0.63), smoothstep(0.62, 0.85, thick));
            c = mix(c, puff, uClouds * cloud * smoothstep(0.02, 0.22, h) * 0.85);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    mesh.frustumCulled = false;
    return mesh;
  }

  private buildPads(): void {
    const plate = (large: boolean) => {
      const r = large ? 1.55 : 0.72;
      const list = this.pads.filter((p) => p.large === large);
      const g = new THREE.PlaneGeometry(r * 2.6, r * 2.6).rotateX(-Math.PI / 2);
      const level = new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1);
      g.setAttribute('aLevel', level);
      const mesh = new THREE.InstancedMesh(g, this.material({
        glowing: true,
        vertex: /* glsl */ `
          attribute float aLevel;
          varying vec2 vUv; varying float vLevel;
          void main() {
            vUv = uv * 2.0 - 1.0; vLevel = aLevel;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
          }`,
        fragment: '',
      }), list.length);
      (mesh.material as THREE.ShaderMaterial).fragmentShader = `${GLSL}${GLOW}
        varying vec2 vUv; varying float vLevel;
        void main() {
          float r = length(vUv) * 1.3;
          float a = atan(vUv.y, vUv.x);
          float ring = line(r - 0.95, 0.045);
          float inner = line(r - 0.55, 0.03) * step(0.0, sin(a * ${large ? '6.0' : '3.0'} + uTime * 2.0));
          float core = 1.0 - smoothstep(0.0, ${large ? '0.9' : '0.45'}, r);
          float halo = max(0.0, 1.0 - r / 1.3);
          vec3 gold = vec3(1.0, 0.55, 0.10);
          vec3 on = gold * (ring * 1.7 + inner * 1.5 + core * (1.5 + 0.35 * sin(uTime * 4.0)) + halo * 0.25);
          vec3 off = vec3(0.10, 0.12, 0.18) * (ring + inner * 0.4);
          // A dark disc below it makes the plate stand out from bright ground.
          gl_FragColor = vec4(mix(off, on, vLevel), uCover * 0.72 * (1.0 - smoothstep(1.0, 1.1, r)));
        }`;
      const m = new THREE.Matrix4();
      list.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, 0.02, p.z)));
      mesh.frustumCulled = false;
      mesh.renderOrder = BACKING;
      this.padPlates[large ? 1 : 0] = mesh;
      this.group.add(mesh);
    };
    plate(false);
    plate(true);
    this.pads.forEach((p, i) => { if (p.large) this.largePads.push(i); });
  }

  /** Show a ring on the glass where something struck it. */
  hit(x: number, y: number, z: number, power: number): void {
    this.impact.uHit.value[this.hitIndex].set(x, y, z, this.shared.uTime.value);
    this.impact.uHitPower.value[this.hitIndex] = Math.min(1.4, power);
    this.hitIndex = (this.hitIndex + 1) % 4;
  }

  /** End a celebration at once. */
  calm(): void { this.shared.uExcite.value = 0; this.shared.uFlash.value.setRGB(0, 0, 0); this.goals.calm(); }

  celebrate(color: THREE.Color): void {
    this.shared.uExcite.value = 1;
    this.shared.uFlash.value.copy(color).multiplyScalar(0.9);
  }

  update({ time, pads, ball }: Frame, dt: number): void {
    this.shared.uTime.value = time;
    this.goals.update(dt, ball);
    this.shared.uExcite.value *= Math.exp(-dt * 0.32);
    this.shared.uFlash.value.multiplyScalar(Math.exp(-dt * 2.6));
    const excite = this.shared.uExcite.value;

    let small = 0;
    let large = 0;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.pads.forEach((p, i) => {
      const level = this.padLevel[i] += ((pads[i] ? 1 : 0) - this.padLevel[i]) * (1 - Math.exp(-dt * 9));
      const attr = this.padPlates[p.large ? 1 : 0].geometry.getAttribute('aLevel') as THREE.InstancedBufferAttribute;
      if (p.large) {
        q.setFromEuler(new THREE.Euler(time * 0.9, time * 1.4 + i, 0));
        const y = 1.05 + Math.sin(time * 2.2 + i) * 0.12;
        const pos = new THREE.Vector3(p.x, y, p.z);
        this.orbs.setMatrixAt(large, m.compose(pos, q, new THREE.Vector3().setScalar(Math.max(level, 0.001))));
        this.orbShells.setMatrixAt(large, m.compose(pos, q.invert(), new THREE.Vector3().setScalar(Math.max(level * (1 + 0.06 * Math.sin(time * 5)), 0.001))));
      }
      attr.setX(p.large ? large++ : small++, level);
      attr.needsUpdate = true;
    });
    this.orbs.instanceMatrix.needsUpdate = this.orbShells.instanceMatrix.needsUpdate = true;

    this.beams.forEach((b, i) => {
      const sway = time * (0.35 + excite * 2.2) + i * 1.7;
      const aim = new THREE.Vector3(Math.sin(sway) * 14, 0, b.position.z * 0.45 + Math.cos(sway * 0.8) * 12);
      const dir = aim.sub(b.position).normalize();
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    });
  }
}

const ROWS = 15;
const ROW_DEPTH = 1.35;
/** Outward distance and height of a seating row. A walkway splits the lower and upper tiers. */
function rowAt(i: number): [number, number] {
  const upper = i >= 8 ? 1 : 0;
  return [2.4 + i * ROW_DEPTH + upper * 1.5, 7.6 + i * 1.12 + upper * 2.2];
}

/** Join two non-indexed geometries, keeping positions only. */
function join(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const pa = a.getAttribute('position').array;
  const pb = b.getAttribute('position').array;
  const all = new Float32Array(pa.length + pb.length);
  all.set(pa, 0);
  all.set(pb, pa.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(all, 3));
  return g;
}
