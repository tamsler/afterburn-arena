import { expect, it } from 'vitest';
import { soak } from './matches';

it('2v2 bot matches finish cleanly with goals for both sides (a)', () => {
  const r = soak(2, 'pro', [1, 2, 3, 4, 5, 6]);
  expect(r.goals[0]).toBeGreaterThan(3);
  expect(r.goals[1]).toBeGreaterThan(3);
  expect(r.stuck).toBeLessThan(8);
});
