import { expect, test } from 'vitest';

import { stockListResponseSchema, stockSchema } from './stocks';

const stock = {
  symbol: 'AAPL',
  name: 'Apple Inc.',
  currency: 'USD',
  price: 189.25,
  asOf: 1_766_102_400_000,
};

test('a valid stock list and a valid stock pass', () => {
  const list = {
    stocks: [
      stock,
      {
        symbol: 'SAP',
        name: 'SAP SE',
        currency: 'EUR',
        price: 231.4,
        asOf: 1_766_102_400_250,
      },
    ],
  };

  expect(stockListResponseSchema.parse(list)).toStrictEqual(list);
  expect(stockSchema.parse(stock)).toStrictEqual(stock);
});

test('an unknown field in the stock list or in one stock is dropped, not rejected', () => {
  const extended = { ...stock, sector: 'Technology' };

  expect(
    stockListResponseSchema.parse({ stocks: [extended], total: 1 }),
  ).toStrictEqual({ stocks: [stock] });
  expect(stockSchema.parse(extended)).toStrictEqual(stock);
});

test.each([
  {
    problem: 'a missing name',
    value: {
      symbol: 'AAPL',
      currency: 'USD',
      price: 189.25,
      asOf: 1_766_102_400_000,
    },
    field: 'name',
  },
  {
    problem: 'a price of 0',
    value: { ...stock, price: 0 },
    field: 'price',
  },
  {
    problem: 'a price below 0',
    value: { ...stock, price: -189.25 },
    field: 'price',
  },
  {
    problem: 'the currency usd',
    value: { ...stock, currency: 'usd' },
    field: 'currency',
  },
  {
    problem: 'an empty ticker',
    value: { ...stock, symbol: '' },
    field: 'symbol',
  },
  {
    problem: 'a missing asOf',
    value: {
      symbol: 'AAPL',
      name: 'Apple Inc.',
      currency: 'USD',
      price: 189.25,
    },
    field: 'asOf',
  },
  {
    problem: 'a fractional asOf',
    value: { ...stock, asOf: 1_766_102_400_000.5 },
    field: 'asOf',
  },
])('a stock with $problem fails, also in the list', ({ value, field }) => {
  expect(stockSchema.safeParse(value).error?.issues).toMatchObject([
    { path: [field] },
  ]);
  expect(
    stockListResponseSchema.safeParse({ stocks: [value] }).error?.issues,
  ).toMatchObject([{ path: ['stocks', 0, field] }]);
});
