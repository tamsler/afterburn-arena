import * as THREE from 'three';

export const TEAM_COLOR = [new THREE.Color(0x148cff), new THREE.Color(0xff6410)] as const;
export const TEAM_CSS = ['#3aa0ff', '#ff7a2a'] as const;
export const WHITE = new THREE.Color(1, 1, 1);

/** GLSL shared by the arena shaders. */
export const GLSL = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBlue;
  uniform vec3 uOrange;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 teamAt(float z) { return mix(uBlue, uOrange, smoothstep(-6.0, 6.0, z)); }
  /** Anti-aliased line of half-width w around d = 0. */
  float line(float d, float w) { float a = fwidth(d) + 1e-4; return 1.0 - smoothstep(w - a, w + a, abs(d)); }
  float gridLine(float v, float size, float w) {
    float d = abs(fract(v / size - 0.5) - 0.5) * size;
    float a = fwidth(v) + 1e-4;
    return (1.0 - smoothstep(w, w + a, d)) * clamp(size * 0.35 / a, 0.0, 1.0);
  }
  /** Distance to the nearest edge of a hexagon tiling, in cell units. */
  float hexEdge(vec2 p) {
    const vec2 s = vec2(1.0, 1.7320508);
    vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
    vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
    vec2 q = abs(dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw);
    return 0.5 - max(dot(q, s * 0.5), q.x);
  }
`;
