import type { Look } from '../../looks';
import { buildBoulder } from './boulder';
import { buildBruin } from './bruin';
import { buildQuill } from './quill';
import type { Meshes } from './shapes';
import { buildVesper } from './vesper';

/** The shapes of a car. All cars with the same body share them. */
export interface Model {
  body: Meshes;
  /** What turns with a wheel, for the left side (+X) and the right. */
  wheels: [Meshes, Meshes];
  /** What steers with a wheel but does not turn. */
  calipers: [Meshes, Meshes];
  /** Distance of a wheel from the middle of the car. */
  wheelX: number;
  /** Height up to which the body is hollow above the wheels. */
  fender: number;
  /** How far the lowest points of the body are below its middle. */
  belly: number;
}

const BUILD: Record<Look['body'], () => Model> = { vesper: buildVesper, bruin: buildBruin, quill: buildQuill, boulder: buildBoulder };
const made = new Map<Look['body'], Model>();

/** Built when first needed, and then kept. */
export function modelOf(body: Look['body']): Model {
  let model = made.get(body);
  if (!model) made.set(body, model = BUILD[body]());
  return model;
}
