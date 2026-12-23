import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA } from '../../sim/constants';

const { goalHalfWidth: GW, goalHeight: GH } = ARENA;

export type P2 = [x: number, y: number];
export type P3 = [x: number, y: number, z: number];

/**
 * What a part does besides reflecting light. `carved` pulses in the team color, `edge` marks the mouth, `race` lets
 * one pulse after the other run through after a goal, `ice` glows from within, `cloth` waves in the wind, and
 * `display` shows arrows and words.
 */
export type Kind = 'plain' | 'carved' | 'edge' | 'race' | 'ice' | 'cloth' | 'display';
export const KINDS: Record<Kind, number> = { plain: 0, carved: 1, edge: 2, race: 3, ice: 4, cloth: 5, display: 6 };
/** A value for a whole part, or one for each corner. */
type Each = number | ((p: THREE.Vector3) => number);

export interface Look {
  color?: number; rough?: number; metal?: number; kind?: Kind;
  /** Brightness in the team color, and when in the pulse it peaks, from 0 to 1. */
  glow?: Each; phase?: number;
  /** Seconds after a goal until the show reaches it. */
  wait?: Each;
  /** How fast it turns round the middle of the disc over the bar, compared with the others. */
  turn?: number;
}

/**
 * Collects the solid parts of a goal in one shape. Goal space has its origin in the middle of the goal line:
 * x runs along the bar, y up, and z away from the field, so nothing may have a z below 0.
 */
export class Parts {
  private readonly list: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, { color = 0, rough = 0.6, metal = 0, kind = 'plain', glow = 0, phase = 0, turn = 0, wait = 0 }: Look): void {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    const c = new THREE.Color(color);
    const at = new THREE.Vector3();
    const fill = (name: string, values: Each[]) => {
      const a = new Float32Array(n * values.length);
      for (let i = 0; i < n; i++) {
        at.fromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute, i);
        a.set(values.map((v) => (typeof v === 'number' ? v : v(at))), i * values.length);
      }
      g.setAttribute(name, new THREE.BufferAttribute(a, values.length));
    };
    fill('color', [c.r, c.g, c.b]);
    fill('aSurf', [rough, metal, glow, phase]);
    fill('aKind', [KINDS[kind], turn, wait]);
    this.list.push(g);
  }

  box(w: number, h: number, d: number, [x, y, z]: P3, look: Look, angle = 0): void {
    this.add(new THREE.BoxGeometry(w, h, d).rotateZ(angle).translate(x, y, z), look);
  }

  /** An outline with a thickness, from z backward, with a beveled edge. */
  slab(outline: P2[], z: number, thick: number, look: Look, bevel = 0.06): void {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    this.add(new THREE.ExtrudeGeometry(shape, {
      depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1,
    }).translate(0, 0, z + bevel), look);
  }

  /** A round rod between two points. */
  tube(from: P3, to: P3, r: number, look: Look, sides = 8): void {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const way = b.clone().sub(a);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize());
    this.add(new THREE.CylinderGeometry(r, r, way.length(), sides).applyQuaternion(turn).translate(mid.x, mid.y, mid.z), look);
  }

  /** A square rod that follows a line. */
  strip(points: P2[], z: number, wide: number, look: Look): void {
    for (let i = 1; i < points.length; i++) {
      const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
      // Neighbors overlap in the corners. A little less depth on every other one keeps them from flickering.
      const deep = wide * (i % 2 ? 1 : 0.94);
      this.box(Math.hypot(x1 - x0, y1 - y0) + wide * 0.98, wide * (i % 2 ? 1 : 0.98), deep, [(x0 + x1) / 2, (y0 + y1) / 2, z + deep / 2], look, Math.atan2(y1 - y0, x1 - x0));
    }
  }

  done(): THREE.BufferGeometry { return mergeGeometries(this.list); }
}

/** A half outline from the outside to the middle, completed with its mirror image. */
export const mirror = (half: P2[]): P2[] => [...half, ...half.filter(([x]) => x !== 0).map(([x, y]): P2 => [-x, y]).reverse()];
/** The outline of a plate around the mouth: up its outer side, down the other, and back along posts and bar. */
export const around = (half: P2[]): P2[] => {
  const [w, h] = [GW + EDGE + 0.02, GH + EDGE + 0.02];
  return [...mirror(half), [-w, 0], [-w, h], [w, h], [w, 0]];
};
/** Random numbers that are the same every time. */
export const dice = (seed: number) => (lo: number, hi: number): number => {
  seed = (seed * 16807) % 2147483647;
  return lo + (seed / 2147483647) * (hi - lo);
};
export const both = (build: (side: 1 | -1) => void): void => { build(1); build(-1); };

/** Width of the lit edge around the mouth. */
export const EDGE = 0.15;

/** The lit edge of the mouth. Its inner side is exactly where posts and bar are solid, in every arena. */
export function mouthEdge(): THREE.BufferGeometry {
  const p = new Parts();
  const look: Look = { kind: 'edge', glow: 1 };
  const z = 0.005 + EDGE / 2;
  both((s) => p.box(EDGE, GH, EDGE, [s * (GW + EDGE / 2), GH / 2, z], look));
  p.box((GW + EDGE) * 2, EDGE, EDGE, [0, GH + EDGE / 2, z], look);
  return p.done();
}
