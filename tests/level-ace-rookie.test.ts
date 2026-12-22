import { expect, it } from 'vitest';
import { series } from './matches';

it('ace beats rookie over a series', () => {
  expect(series('ace', 'rookie')).toBeGreaterThanOrEqual(8);
});
