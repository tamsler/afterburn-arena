import { expect, it } from 'vitest';
import { soak } from './matches';

it('1v1 bot matches finish cleanly with goals for both sides (b)', () => {
  const r = soak(1, 'pro', [7, 8, 9, 10, 11, 12]);
  expect(r.goals[0]).toBeGreaterThan(3);
  expect(r.goals[1]).toBeGreaterThan(3);
  expect(r.stuck).toBeLessThan(8);
});
