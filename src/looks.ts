/**
 * What a player can choose for their own car. Plain data without Three.js, so that the settings,
 * the menu and the tests can use it. The first of each list is the original.
 *
 * Everything that glows stays in the team color, whatever is chosen here. Paint and accents keep
 * well away from the orange of the other team.
 */
export const BODIES = { vesper: 'Vesper', bruin: 'Bruin', quill: 'Quill', boulder: 'Boulder' } as const;

/** The original paint is the team color itself, which is why it has no color of its own. */
export const PAINTS = {
  azure: { name: 'Azure', color: null },
  ice: { name: 'Ice', color: 0x9fdcff },
  teal: { name: 'Teal', color: 0x0fc4b8 },
  cobalt: { name: 'Cobalt', color: 0x1a36f0 },
  midnight: { name: 'Midnight', color: 0x0c1a4d },
  violet: { name: 'Violet', color: 0x6a35f5 },
} as const;

/** Colors of the wing and the wheel spokes. */
export const ACCENTS = {
  steel: { name: 'Steel', wing: 0x0c0f16, spokes: 0x8a93a3 },
  white: { name: 'White', wing: 0xe8edf5, spokes: 0xe8edf5 },
  lemon: { name: 'Lemon', wing: 0xf0ee28, spokes: 0xf0ee28 },
  lime: { name: 'Lime', wing: 0x6ff02c, spokes: 0x6ff02c },
  pink: { name: 'Pink', wing: 0xff3fc0, spokes: 0xff3fc0 },
  black: { name: 'Black', wing: 0x07080b, spokes: 0x07080b },
} as const;

export const TRAILS = { jet: 'Jet', helix: 'Helix', sparks: 'Sparks', pulse: 'Pulse' } as const;
export const BLASTS = { shockwave: 'Shockwave', fireworks: 'Fireworks', vortex: 'Vortex', geyser: 'Geyser' } as const;

export interface Look {
  body: keyof typeof BODIES;
  paint: keyof typeof PAINTS;
  accent: keyof typeof ACCENTS;
  trail: keyof typeof TRAILS;
  blast: keyof typeof BLASTS;
}

export const ORIGINAL: Look = { body: 'vesper', paint: 'azure', accent: 'steel', trail: 'jet', blast: 'shockwave' };
export const LOOK_KEYS = Object.keys(ORIGINAL) as (keyof Look)[];

/** Bots keep the original look, with the two original bodies taking turns. */
export const botLook = (seat: number, team: 0 | 1): Look => ({ ...ORIGINAL, body: (seat + team) % 2 ? 'bruin' : 'vesper' });

export const sameLook = (a: Look, b: Look): boolean => LOOK_KEYS.every((k) => a[k] === b[k]);
