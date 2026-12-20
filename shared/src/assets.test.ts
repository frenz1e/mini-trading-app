import { expect, test } from 'vitest';

import { assetListResponseSchema, assetSchema } from './assets';

const asset = {
  symbol: 'AAPL',
  name: 'Apple Inc.',
  currency: 'USD',
  price: 189.25,
  asOf: 1_766_102_400_000,
};

test('a valid asset list and a valid asset pass', () => {
  const list = {
    assets: [
      asset,
      {
        symbol: 'SAP',
        name: 'SAP SE',
        currency: 'EUR',
        price: 231.4,
        asOf: 1_766_102_400_250,
      },
    ],
  };

  expect(assetListResponseSchema.parse(list)).toStrictEqual(list);
  expect(assetSchema.parse(asset)).toStrictEqual(asset);
});

test('an unknown field in the asset list or in one asset is dropped, not rejected', () => {
  const extended = { ...asset, sector: 'Technology' };

  expect(
    assetListResponseSchema.parse({ assets: [extended], total: 1 }),
  ).toStrictEqual({ assets: [asset] });
  expect(assetSchema.parse(extended)).toStrictEqual(asset);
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
    value: { ...asset, price: 0 },
    field: 'price',
  },
  {
    problem: 'a price below 0',
    value: { ...asset, price: -189.25 },
    field: 'price',
  },
  {
    problem: 'the currency usd',
    value: { ...asset, currency: 'usd' },
    field: 'currency',
  },
  {
    problem: 'an empty ticker',
    value: { ...asset, symbol: '' },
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
    value: { ...asset, asOf: 1_766_102_400_000.5 },
    field: 'asOf',
  },
])('an asset with $problem fails, also in the list', ({ value, field }) => {
  expect(assetSchema.safeParse(value).error?.issues).toMatchObject([
    { path: [field] },
  ]);
  expect(
    assetListResponseSchema.safeParse({ assets: [value] }).error?.issues,
  ).toMatchObject([{ path: ['assets', 0, field] }]);
});
