import * as THREE from 'three';
import { BALL } from '../sim/constants';
import type { Frame } from '../replay/frame';
import { TEAM_COLOR, WHITE } from './palette';
import { GLOW, GLOWING, theme } from './theme';

/** Seam pattern: panel centers are the corners and face centers of an icosahedron. */
function panelCenters(): THREE.Vector3[] {
  const g = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
  const out: THREE.Vector3[] = [];
  const addUnique = (v: THREE.Vector3) => { if (!out.some((o) => o.distanceTo(v) < 0.01)) out.push(v); };
  for (let i = 0; i < g.count; i += 3) {
    const t = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(g, i + k).normalize());
    t.forEach(addUnique);
    addUnique(t[0].clone().add(t[1]).add(t[2]).normalize());
  }
  return out;
}

export class BallView {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private readonly marker: THREE.Mesh;
  private readonly uniforms = { uGlow: { value: new THREE.Color(0.6, 0.8, 1) }, uHeat: { value: 0 } };
  private readonly markerUniforms = { uColor: { value: new THREE.Color() }, uHeight: { value: 0 }, uTime: { value: 0 }, uCover: theme.uCover };
  private readonly glow = new THREE.Color(0.7, 0.85, 1);
  private readonly light = new THREE.PointLight(0xffffff, 0, 14, 1.8);

  constructor() {
    const centers = panelCenters();
    const material = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, metalness: 0.55, roughness: 0.3 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms, { uCenters: { value: centers } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vLocal; uniform vec3 uGlow; uniform float uHeat; uniform vec3 uCenters[${centers.length}];
          float panelEdge; float panelKind;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 dirL = normalize(vLocal);
          float best = -1.0, second = -1.0; panelKind = 0.0;
          for (int i = 0; i < ${centers.length}; i++) {
            float d = dot(dirL, uCenters[i]);
            if (d > best) { second = best; best = d; panelKind = float(i); } else if (d > second) second = d;
          }
          panelEdge = acos(clamp(second, -1.0, 1.0)) - acos(clamp(best, -1.0, 1.0));
          float dark = step(0.5, fract(panelKind * 0.37));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.055, 0.075), dark);
          diffuseColor.rgb *= smoothstep(0.02, 0.10, panelEdge) * 0.8 + 0.2;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float seam = 1.0 - smoothstep(0.012, 0.045, panelEdge);
          float rim = pow(clamp(1.0 - abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += uGlow * (seam * (1.5 + uHeat * 2.5) + rim * (0.35 + uHeat));`);
    };
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(BALL.radius, 12), material);

    this.marker = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.markerUniforms, ...GLOWING,
        vertexShader: `varying vec2 vUv; void main() { vUv = (uv - 0.5) * 6.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `${GLOW}
          uniform vec3 uColor; uniform float uHeight; uniform float uTime; varying vec2 vUv;
          float ring(float r, float at, float w) { float a = fwidth(r); return 1.0 - smoothstep(w, w + a, abs(r - at)); }
          void main() {
            float r = length(vUv);
            float air = smoothstep(0.15, 1.6, uHeight);
            float outer = 1.05 + 1.5 * clamp(uHeight / 16.0, 0.0, 1.0);
            float a = atan(vUv.y, vUv.x) + uTime * 1.2;
            float dash = smoothstep(-0.1, 0.1, sin(a * 4.0) + 0.5);
            float c = ring(r, outer, 0.05) * dash + ring(r, 0.18, 0.05) + (1.0 - smoothstep(0.0, outer, r)) * 0.18;
            // A dark disc below it makes the marker stand out from bright ground.
            float disc = uCover * (1.0 - smoothstep(outer, outer + 0.18, r)) * 0.62 * air;
            vec4 lit = glowing(uColor * c * air * 1.7);
            gl_FragColor = vec4(lit.rgb, max(lit.a, disc));
          }`,
      }),
    );
    this.marker.renderOrder = 4;
    this.group.add(this.mesh, this.marker, this.light);
  }

  /** Current glow color, following the team that last touched the ball. */
  get color(): THREE.Color { return this.glow; }

  update(frame: Frame, dt: number): void {
    const { ball } = frame;
    this.mesh.visible = this.marker.visible = ball.active;
    const target = frame.lastTouch === null ? new THREE.Color(0.7, 0.85, 1) : TEAM_COLOR[frame.lastTouch];
    this.glow.lerp(target, 1 - Math.exp(-dt * 10));
    const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    this.uniforms.uGlow.value.copy(this.glow);
    this.uniforms.uHeat.value += (Math.min(1, speed / 40) - this.uniforms.uHeat.value) * (1 - Math.exp(-dt * 6));
    this.mesh.position.set(ball.pos.x, ball.pos.y, ball.pos.z);
    this.mesh.quaternion.set(ball.rot.x, ball.rot.y, ball.rot.z, ball.rot.w);
    this.light.position.copy(this.mesh.position);
    this.light.color.copy(this.glow).lerp(WHITE, 0.3);
    this.light.intensity = ball.active ? 10 + this.uniforms.uHeat.value * 30 : 0;
    this.marker.position.set(ball.pos.x, 0.03, ball.pos.z);
    this.markerUniforms.uColor.value.copy(this.glow).lerp(WHITE, 0.35);
    this.markerUniforms.uHeight.value = ball.pos.y - BALL.radius;
    this.markerUniforms.uTime.value = frame.time;
  }
}
