import { PACKS, type PackId } from './practice/shots';

export type Bests = Partial<Record<PackId, number>>;

const KEY = 'afterburn-arena:training';

/** Best results of the training packs. Anything missing, invalid or blocked counts as no result. */
export function loadBests(): Bests {
  const out: Bests = {};
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown> | null;
    for (const { id, shots } of Object.values(PACKS)) {
      const n = saved?.[id];
      if (Number.isInteger(n) && (n as number) >= 0 && (n as number) <= shots.length) out[id] = n as number;
    }
  } catch { /* Storage is blocked or damaged: start without results. */ }
  return out;
}

/** Note a finished pack. Returns true if it is better than ever before. */
export function recordBest(bests: Bests, id: PackId, score: number): boolean {
  // Another tab may have saved results since this page was opened.
  const saved = loadBests();
  for (const key of Object.keys(saved) as PackId[]) bests[key] = Math.max(bests[key] ?? 0, saved[key]!);
  const before = bests[id];
  if (before !== undefined && score <= before) return false;
  bests[id] = score;
  try { localStorage.setItem(KEY, JSON.stringify(bests)); } catch { /* Kept until the page is closed. */ }
  return score > 0;
}
