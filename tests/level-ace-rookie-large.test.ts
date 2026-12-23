import { expect, it } from 'vitest';
import { series } from './matches';

it('ace beats rookie over a series in a large arena', () => {
  expect(series('ace', 'rookie', 'large')).toBeGreaterThanOrEqual(8);
});
