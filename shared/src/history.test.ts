import { expect, test } from 'vitest';

import {
  historyQuerySchema,
  periodSchema,
  priceHistoryResponseSchema,
} from './history';

const periods = ['1D', '1W', '1M', '3M', '1Y'];

const candle = {
  time: 1_766_102_100_000,
  open: 189.1,
  high: 189.8,
  low: 188.9,
  close: 189.5,
};

const history = {
  interval: 300_000,
  asOf: 1_766_102_412_000,
  candles: [
    candle,
    {
      time: 1_766_102_400_000,
      open: 189.5,
      high: 189.6,
      low: 189.2,
      close: 189.25,
    },
  ],
};

test('a valid history passes', () => {
  expect(priceHistoryResponseSchema.parse(history)).toStrictEqual(history);
});

test('an unknown field in the history is dropped, not rejected', () => {
  const extended = {
    ...history,
    period: '1D',
    candles: history.candles.map((each) => ({ ...each, volume: 1200 })),
  };

  expect(priceHistoryResponseSchema.parse(extended)).toStrictEqual(history);
});

test.each([
  {
    problem: 'no candles',
    value: { ...history, candles: [] },
    path: ['candles'],
  },
  {
    problem: 'a fractional time',
    value: {
      ...history,
      candles: [{ ...candle, time: 1_766_102_100_000.5 }],
    },
    path: ['candles', 0, 'time'],
  },
  {
    problem: 'an interval of 0',
    value: { ...history, interval: 0 },
    path: ['interval'],
  },
])('a history with $problem fails', ({ value, path }) => {
  expect(
    priceHistoryResponseSchema.safeParse(value).error?.issues,
  ).toMatchObject([{ path }]);
});

test('the periods are 1D, 1W, 1M, 3M and 1Y, in this order', () => {
  expect(periodSchema.options).toStrictEqual(periods);
});

test.each(periods)('the query takes the period %s', (period) => {
  expect(historyQuerySchema.parse({ period })).toStrictEqual({ period });
});

test.each([
  { problem: 'the period 5Y', value: { period: '5Y' } },
  { problem: 'the period 2D', value: { period: '2D' } },
  { problem: 'a missing period', value: {} },
])('the query rejects $problem', ({ value }) => {
  expect(historyQuerySchema.safeParse(value).error?.issues).toMatchObject([
    { path: ['period'] },
  ]);
});
