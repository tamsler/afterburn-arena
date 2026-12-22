import { expect, it } from 'vitest';
import { series } from './matches';

it('ace beats pro over a series', () => {
  expect(series('ace', 'pro')).toBeGreaterThanOrEqual(6);
});
