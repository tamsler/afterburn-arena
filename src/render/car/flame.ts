import * as THREE from 'three';
import { GLOW, GLOWING, theme } from '../theme';

export const flameMaterial = (color: THREE.Color) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: color }, uTime: { value: 0 }, uPower: { value: 0 }, uCover: theme.uCover }, ...GLOWING, side: THREE.DoubleSide,
  vertexShader: `
    uniform float uTime; uniform float uPower; varying float vT; varying vec3 vN; varying vec3 vV;
    void main() {
      vT = uv.y; vec3 p = position;
      float flick = 1.0 + 0.22 * sin(uTime * 95.0) + 0.14 * sin(uTime * 61.0 + 2.0);
      p.z *= uPower * flick; p.xy *= 1.0 + 0.18 * sin(uTime * 70.0 + p.z * 14.0) * vT;
      vec4 v = modelViewMatrix * vec4(p, 1.0); vV = -v.xyz; vN = normalMatrix * normal;
      gl_Position = projectionMatrix * v;
    }`,
  fragmentShader: `${GLOW}
    uniform vec3 uColor; uniform float uPower; varying float vT; varying vec3 vN; varying vec3 vV;
    void main() {
      float face = abs(dot(normalize(vN), normalize(vV)));
      float left = clamp(1.0 - vT, 0.0, 1.0);
      float core = pow(left, 2.2) * face;
      vec3 c = mix(uColor * 1.5, vec3(1.9, 1.8, 1.6), core) * pow(left, 1.3) * (0.3 + 0.7 * face);
      gl_FragColor = glowing(c * step(0.02, uPower));
    }`,
});
