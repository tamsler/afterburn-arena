import { expect, it } from 'vitest';
import { series } from './matches';

it('ace beats pro over a series in a large arena', () => {
  expect(series('ace', 'pro', 'large')).toBeGreaterThanOrEqual(6);
});
