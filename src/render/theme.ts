import * as THREE from 'three';
import type { ArenaId } from '../arenas';

/**
 * What each arena looks like. An arena is only numbers: every shader reads them from the uniforms
 * below, so changing the arena builds nothing and causes no pause. Colors are linear.
 */

type RGB = readonly [number, number, number];

export interface Theme {
  /** The two tones of the ground, and how much of the team colors it takes on. */
  groundA: RGB; groundB: RGB; groundTeam: number;
  /** How the two tones are spread: 0 for mown bands, 1 for ripples made by the wind. */
  ripple: number;
  /** Strength of the hexagon seams, and of the colored light that cars, ball and explosions throw on the ground. */
  seam: number; pool: number;
  /** Field lines, and how far they turn to the team color toward the goals. */
  line: RGB; lineTeam: number;
  /** Tire marks, dust, clods, and blades of grass or whatever else flies up. */
  mark: RGB; dust: RGB; clod: RGB; blade: RGB;
  barrier: RGB; seats: RGB; roof: RGB;
  /** Team color on barrier and seats, brightness of the crowd, and of its glow sticks and the lamps on the roof. */
  standTeam: number; crowd: number; lamps: number;
  glass: RGB; glassAlpha: number;
  /** Strength of the light beams and of the grid on the ceiling. */
  beams: number; ceiling: number;
  /** Sky at the horizon and overhead, and how fast one turns into the other. */
  skyLow: RGB; skyHigh: RGB; skyCurve: number;
  stars: number; veil: number; clouds: number; northernLights: number;
  /** How far the sun shades the upper stands. */
  sun: number;
  /**
   * How much a glowing thing hides what is behind it, from 0 to 1. Added light is enough on dark ground.
   * On bright ground it would turn pale, so there it has to cover the ground as well.
   */
  cover: number;
  /** How many times more than that the thin trails hide, so that even their faint ends show on sand and snow. */
  trail: number;
  /** Exposure, strength of the bloom and from what brightness it starts, and how far the edges of the view are darkened. */
  exposure: number; bloom: number; bloomFrom: number; vignette: number;
  hemisphere: { sky: number; ground: number; power: number };
  /** Two lights, over the left of the Blue end and the right of the Orange end. */
  lights: readonly [number, number]; lightPower: number;
  /** The room that paint reflects: its walls, its floor if it has one, its lamps, and how strongly. */
  room: { walls: RGB; floor?: RGB; lamps: number }; reflect: number;
}

export const THEMES: Record<ArenaId, Theme> = {
  neon: {
    groundA: [0.010, 0.016, 0.030], groundB: [0.016, 0.024, 0.044], groundTeam: 1, ripple: 0, seam: 1, pool: 1,
    line: [0.75, 0.85, 1], lineTeam: 1,
    mark: [0.085, 0.054, 0.034], dust: [0.17, 0.125, 0.09], clod: [0.085, 0.058, 0.04], blade: [0.05, 0.15, 0.06],
    barrier: [0.006, 0.009, 0.018], seats: [0.007, 0.010, 0.020], roof: [0.008, 0.011, 0.022],
    standTeam: 0, crowd: 1, lamps: 1, glass: [0.006, 0.010, 0.022], glassAlpha: 1, beams: 1, ceiling: 1,
    skyLow: [0.050, 0.020, 0.095], skyHigh: [0.004, 0.006, 0.020], skyCurve: 0.45, stars: 1, veil: 1, clouds: 0, northernLights: 0, sun: 0,
    cover: 0, trail: 1, exposure: 1.15, bloom: 0.62, bloomFrom: 0.72, vignette: 0.75,
    hemisphere: { sky: 0x9db8ff, ground: 0x1a1030, power: 0.45 }, lights: [0x8fc4ff, 0xffb98f], lightPower: 1.2,
    // The same as 0x05070f, which the walls had before they became numbers here.
    room: { walls: [0.0015176, 0.0021247, 0.0047770], lamps: 1 }, reflect: 0.75,
  },
  daylight: {
    groundA: [0.046, 0.112, 0.024], groundB: [0.074, 0.162, 0.036], groundTeam: 0.35, ripple: 0, seam: 0.16, pool: 0.35,
    line: [0.82, 0.86, 0.84], lineTeam: 0.35,
    mark: [0.105, 0.066, 0.040], dust: [0.25, 0.18, 0.12], clod: [0.12, 0.08, 0.05], blade: [0.07, 0.20, 0.05],
    barrier: [0.115, 0.125, 0.145], seats: [0.165, 0.175, 0.195], roof: [0.24, 0.25, 0.27],
    standTeam: 0.06, crowd: 3.4, lamps: 0.4, glass: [0.03, 0.045, 0.055], glassAlpha: 0.5, beams: 0, ceiling: 0.35,
    skyLow: [0.40, 0.57, 0.74], skyHigh: [0.045, 0.17, 0.54], skyCurve: 0.7, stars: 0, veil: 0, clouds: 1, northernLights: 0, sun: 1,
    cover: 1, trail: 1, exposure: 1.05, bloom: 0.35, bloomFrom: 1.9, vignette: 0.4,
    hemisphere: { sky: 0xcfe4ff, ground: 0x4a5a30, power: 0.85 }, lights: [0xfff1d8, 0xd8e4ff], lightPower: 2.1,
    room: { walls: [0.20, 0.30, 0.48], floor: [0.05, 0.12, 0.03], lamps: 1 }, reflect: 0.6,
  },
  // Pale sand below a violet sky. Orange sand or a red sunset would compete with the Orange team.
  dunes: {
    groundA: [0.215, 0.148, 0.078], groundB: [0.365, 0.268, 0.158], groundTeam: 0.5, ripple: 1, seam: 0.3, pool: 0.4,
    line: [1, 0.97, 0.94], lineTeam: 0.3,
    mark: [0.085, 0.055, 0.040], dust: [0.38, 0.29, 0.20], clod: [0.20, 0.145, 0.095], blade: [0.27, 0.20, 0.13],
    barrier: [0.040, 0.026, 0.040], seats: [0.060, 0.040, 0.056], roof: [0.070, 0.045, 0.065],
    standTeam: 0.02, crowd: 2, lamps: 0.8, glass: [0.020, 0.012, 0.030], glassAlpha: 0.8, beams: 0.5, ceiling: 0.7,
    skyLow: [0.50, 0.20, 0.32], skyHigh: [0.050, 0.035, 0.170], skyCurve: 0.55, stars: 0.6, veil: 0, clouds: 0, northernLights: 0, sun: 0,
    cover: 1, trail: 2, exposure: 1.1, bloom: 0.45, bloomFrom: 1.4, vignette: 0.55,
    hemisphere: { sky: 0xd8c4ec, ground: 0x7a5c40, power: 0.8 }, lights: [0xe8d4ff, 0xffd8c8], lightPower: 1.7,
    room: { walls: [0.10, 0.06, 0.12], floor: [0.16, 0.12, 0.08], lamps: 1 }, reflect: 0.65,
  },
  // Snow at night, no brighter than it has to be: white dust, the ball and pale paint must stand out from it.
  aurora: {
    groundA: [0.150, 0.208, 0.290], groundB: [0.230, 0.300, 0.385], groundTeam: 0.8, ripple: 0.8, seam: 0.4, pool: 0.45,
    line: [0.010, 0.030, 0.100], lineTeam: 0.12,
    mark: [0.045, 0.068, 0.115], dust: [0.40, 0.46, 0.54], clod: [0.42, 0.49, 0.58], blade: [0.34, 0.41, 0.50],
    barrier: [0.014, 0.020, 0.034], seats: [0.020, 0.028, 0.044], roof: [0.024, 0.033, 0.050],
    standTeam: 0.01, crowd: 1.5, lamps: 0.9, glass: [0.008, 0.016, 0.026], glassAlpha: 0.9, beams: 0.6, ceiling: 0.5,
    skyLow: [0.012, 0.045, 0.075], skyHigh: [0.004, 0.010, 0.030], skyCurve: 0.5, stars: 1, veil: 0, clouds: 0, northernLights: 1, sun: 0,
    cover: 1, trail: 2.4, exposure: 1.1, bloom: 0.5, bloomFrom: 1.2, vignette: 0.6,
    hemisphere: { sky: 0xb8d4ff, ground: 0x60708c, power: 0.75 }, lights: [0xb4d6ff, 0xffe6d4], lightPower: 1.5,
    room: { walls: [0.03, 0.055, 0.09], floor: [0.13, 0.17, 0.23], lamps: 1 }, reflect: 0.7,
  },
};

const color = () => ({ value: new THREE.Color() });
const number = () => ({ value: 0 });

/** Shared by all materials. `GLOW` and the arena's shaders declare the ones they use. */
export const theme = {
  uGroundA: color(), uGroundB: color(), uGroundTeam: number(), uRipple: number(), uSeam: number(), uPool: number(), uLine: color(), uLineTeam: number(), uMark: color(),
  uBarrier: color(), uSeats: color(), uRoof: color(), uStandTeam: number(), uCrowd: number(), uLamps: number(), uGlass: color(), uGlassAlpha: number(),
  uBeams: number(), uCeiling: number(), uSkyLow: color(), uSkyHigh: color(), uSkyCurve: number(), uStars: number(), uVeil: number(), uClouds: number(), uNorthernLights: number(), uSun: number(),
  uCover: number(), uTrail: number(),
};

/** Colors that are handed to particles one by one. */
export const soil = { dust: new THREE.Color(), clod: new THREE.Color(), blade: new THREE.Color() };

/** Make every material show this arena. Light and exposure belong to the scene, so `World` sets those. */
export function applyTheme(id: ArenaId): Theme {
  const t = THEMES[id];
  const shown = t as unknown as Record<string, RGB | number>;
  for (const [name, uniform] of Object.entries(theme)) {
    const value = shown[name[1].toLowerCase() + name.slice(2)];
    if (uniform.value instanceof THREE.Color) uniform.value.setRGB(...(value as [number, number, number]));
    else uniform.value = value as number;
  }
  for (const part of ['dust', 'clod', 'blade'] as const) soil[part].setRGB(...(t[part] as [number, number, number]));
  return t;
}
applyTheme('neon');

/** GLSL for things that glow: how bright they are decides how much they hide, if the arena asks for it. */
export const GLOW = /* glsl */ `
  uniform float uCover;
  float covering(vec3 c) { return uCover * min(0.92, max(c.r, max(c.g, c.b))); }
  /** A glowing color for a material with \`GLOWING\`. */
  vec4 glowing(vec3 c) { return vec4(c, covering(c)); }
  /** For something large that sweeps over the view, through which play has to stay visible. */
  vec4 sheer(vec3 c) { return vec4(c * (1.0 - 0.5 * uCover), covering(c) * 0.45); }
  /** The same on a surface that is not see-through. */
  vec3 shine(vec3 base, vec3 c) { return base * (1.0 - covering(c)) + c; }
`;

/** Blending for materials that write \`glowing\`: light is added after what is behind has been dimmed. */
export const GLOWING = {
  transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;
