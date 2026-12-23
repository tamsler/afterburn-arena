import { expect, it } from 'vitest';
import { series } from './matches';

it('pro beats rookie over a series in a large arena', () => {
  expect(series('pro', 'rookie', 'large')).toBeGreaterThanOrEqual(7);
});
