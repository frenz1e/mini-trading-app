import { expect, test } from 'vitest';

import { formatPrice } from './format-price';

test('a price is formatted by its currency in en-US, with cents and thousands separators', () => {
  expect(formatPrice(338.12, 'USD')).toBe('$338.12');
  expect(formatPrice(1106, 'USD')).toBe('$1,106.00');
});
