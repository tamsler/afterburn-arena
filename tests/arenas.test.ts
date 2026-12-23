import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ARENAS, type ArenaId } from '../src/arenas';
import { applyTheme, soil, theme, THEMES } from '../src/render/theme';
import { CHOICES, DEFAULTS, loadSettings, saveSettings } from '../src/settings';

const ids = Object.keys(ARENAS) as ArenaId[];

afterEach(() => { vi.unstubAllGlobals(); applyTheme('neon'); });

describe('the choice of arena', () => {
  const store = (first?: string) => {
    const data: Record<string, string> = first ? { 'afterburn-arena:settings': first } : {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } });
  };

  it('starts with the neon stadium', () => {
    store();
    expect(loadSettings().arena).toBe('neon');
    expect(CHOICES.arena).toEqual(ids);
  });

  it('is remembered', () => {
    store();
    for (const arena of ids) {
      saveSettings({ ...DEFAULTS, arena });
      expect(loadSettings()).toEqual({ ...DEFAULTS, arena });
    }
  });

  it('falls back to the neon stadium if it is not known, and keeps the other settings', () => {
    store(JSON.stringify({ arena: 'moon', volume: 30 }));
    expect(loadSettings()).toEqual({ ...DEFAULTS, volume: 30 });
  });
});

describe('themes', () => {
  it.each(ids)('%s hands every one of its values to the shaders', (id) => {
    for (const u of Object.values(theme)) if (u.value instanceof THREE.Color) u.value.setRGB(-1, -1, -1); else u.value = -1;
    applyTheme(id);
    for (const [name, u] of Object.entries(theme)) {
      const want = (THEMES[id] as unknown as Record<string, number | number[]>)[name[1].toLowerCase() + name.slice(2)];
      expect(want, name).toBeDefined();
      expect(u.value instanceof THREE.Color ? u.value.toArray() : u.value, name).toEqual(want);
    }
    expect(soil.dust.toArray()).toEqual(THEMES[id].dust);
    expect(soil.clod.toArray()).toEqual(THEMES[id].clod);
    expect(soil.blade.toArray()).toEqual(THEMES[id].blade);
  });

  it('has no value that nothing uses', () => {
    // These belong to the scene or to single particles, so they are not uniforms.
    const elsewhere = ['dust', 'clod', 'blade', 'exposure', 'bloom', 'bloomFrom', 'vignette', 'hemisphere', 'lights', 'lightPower', 'room', 'reflect'];
    const uniforms = Object.keys(theme).map((n) => n[1].toLowerCase() + n.slice(2));
    for (const id of ids) expect(Object.keys(THEMES[id]).sort()).toEqual([...uniforms, ...elsewhere].sort());
  });

  const light = ([r, g, b]: readonly number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  it.each(ids)('%s has lines and marks that stand out from its ground', (id) => {
    const t = THEMES[id];
    for (const ground of [t.groundA, t.groundB]) {
      const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      expect(ratio(light(t.line), light(ground))).toBeGreaterThan(3);
      expect(Math.max(...t.mark.map((c, i) => Math.abs(c - ground[i])))).toBeGreaterThan(0.03);
    }
  });

  it.each(ids)('%s covers what is behind a glow if its ground is bright', (id) => {
    if (light(THEMES[id].groundB) > 0.05) expect(THEMES[id].cover).toBeGreaterThan(0.5);
  });

  it('leaves night glows as pure light', () => { expect(THEMES.neon.cover).toBe(0); });
});
