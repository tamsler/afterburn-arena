import { expect, it } from 'vitest';
import { series } from './matches';

it('pro beats rookie over a series', () => {
  expect(series('pro', 'rookie')).toBeGreaterThanOrEqual(7);
});
