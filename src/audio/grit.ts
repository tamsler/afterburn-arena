import type { Ground } from '../arenas';
import type { Noises } from './mixer';

/** What a ground sounds like. Every number about the sound of turf, sand and snow is here. */
export interface Grit {
  /** What breaks under a tire, and what patters against the car or falls after an explosion. */
  grains: keyof Noises;
  bits: keyof Noises;
  /** Loudness of the low rumble under the grains of a slipping tire. */
  rumble: number;
  /** Pitch of the grains in hertz for a light slip, how much deeper a full slip is, and how narrow the band is. */
  tear: { hz: number; drop: number; q: number; level: number };
  patter: { hz: number; q: number; level: number };
  /** The flame on the ground: everything above this pitch is left out. */
  scour: { hz: number; level: number };
  /** Compared with turf: pitch and length of landings, bounces and what rains down, and how loud ground is that is pressed or that falls. */
  hit: { pitch: number; time: number; press: number; fall: number };
}

export const GRIT: Record<Ground, Grit> = {
  turf: {
    grains: 'crackle', bits: 'patter', rumble: 0.55,
    tear: { hz: 1400, drop: 650, q: 0.5, level: 1 }, patter: { hz: 2300, q: 0.6, level: 1 }, scour: { hz: 750, level: 1 },
    hit: { pitch: 1, time: 1, press: 1, fall: 1 },
  },
  // Soft and bright, without single clods.
  sand: {
    grains: 'sand', bits: 'spray', rumble: 0.3,
    tear: { hz: 3600, drop: 1500, q: 0.45, level: 0.64 }, patter: { hz: 5200, q: 0.5, level: 0.6 }, scour: { hz: 2600, level: 0.45 },
    hit: { pitch: 2.6, time: 1.25, press: 0.42, fall: 0.42 },
  },
  // Packed snow gives way in short creaks.
  snow: {
    grains: 'snow', bits: 'lumps', rumble: 0.45,
    tear: { hz: 2100, drop: 700, q: 0.6, level: 1.15 }, patter: { hz: 1000, q: 0.6, level: 1 }, scour: { hz: 1700, level: 0.65 },
    hit: { pitch: 1.7, time: 0.9, press: 2.2, fall: 0.8 },
  },
};
