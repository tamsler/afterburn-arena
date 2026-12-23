/**
 * The arenas a player can choose between. Plain data without Three.js, so that the settings, the
 * menu and the tests can use it. The first is the original. What each looks like is in `render/theme.ts`.
 */
export const ARENAS = { neon: 'Neon', daylight: 'Daylight' } as const;

export type ArenaId = keyof typeof ARENAS;
