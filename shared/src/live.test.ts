import { expect, test } from 'vitest';

import { subscriptionSchema, tickSchema } from './live';

const tick = { symbol: 'AAPL', price: 189.27, time: 1_766_102_413_000 };

test('a valid tick and a valid subscription pass, an empty subscription included', () => {
  const subscription = { symbols: ['AAPL', 'MSFT'] };

  expect(tickSchema.parse(tick)).toStrictEqual(tick);
  expect(subscriptionSchema.parse(subscription)).toStrictEqual(subscription);
  expect(subscriptionSchema.parse({ symbols: [] })).toStrictEqual({
    symbols: [],
  });
});

test.each([
  {
    problem: 'a price of 0',
    value: { ...tick, price: 0 },
    field: 'price',
  },
  {
    problem: 'a fractional time',
    value: { ...tick, time: 1_766_102_413_000.5 },
    field: 'time',
  },
  {
    problem: 'a missing time',
    value: { symbol: 'AAPL', price: 189.27 },
    field: 'time',
  },
])('a tick with $problem fails', ({ value, field }) => {
  expect(tickSchema.safeParse(value).error?.issues).toMatchObject([
    { path: [field] },
  ]);
});
