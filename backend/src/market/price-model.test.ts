import { describe, expect, test } from 'vitest';

import { tickPrice } from './price-model';

describe('the jitter of a tick price', () => {
  // n is 1.5 basis points of the price in cents, rounded, and at least 1.
  test.each([
    { latent: 25.004, rounded: 2500, n: 1 },
    { latent: 200.006, rounded: 20001, n: 3 },
    { latent: 1500.002, rounded: 150000, n: 23 },
  ])(
    'at $latent it spans ±$n cents around the rounded latent price',
    ({ latent, rounded, n }) => {
      const spread = 2 * n + 1;
      // A forced random for each of the 2n + 1 whole numbers of cents.
      const prices = Array.from({ length: spread }, (_, index) =>
        tickPrice(latent, 100, () => (index + 0.5) / spread),
      );

      expect(prices).toStrictEqual(
        Array.from(
          { length: spread },
          (_, index) => (rounded - n + index) / 100,
        ),
      );
      expect(tickPrice(latent, 100, () => 0)).toBe((rounded - n) / 100);
      expect(tickPrice(latent, 100, () => 1 - Number.EPSILON)).toBe(
        (rounded + n) / 100,
      );
    },
  );

  test('a latent price of a fraction of a cent still gives a price of one cent', () => {
    expect(tickPrice(0.004, 100, () => 0)).toBe(0.01);
    expect(tickPrice(0.004, 100, () => 0.5)).toBe(0.01);
    expect(tickPrice(0.004, 100, () => 1 - Number.EPSILON)).toBe(0.01);
  });
});
