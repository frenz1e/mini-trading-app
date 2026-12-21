import type { PriceHistoryResponse } from 'shared';
import { expect, test } from 'vitest';

import { foldTick } from './utils';

// Three candles of a minute, the last one open at 120_000 up to `asOf`.
const history: PriceHistoryResponse = {
  interval: 60_000,
  asOf: 150_000,
  candles: [
    { time: 0, open: 100, high: 102, low: 99, close: 101 },
    { time: 60_000, open: 101, high: 103, low: 100, close: 102 },
    { time: 120_000, open: 102, high: 104, low: 101, close: 103 },
  ],
};

test('a tick within the last interval moves the last candle; the others keep their objects', () => {
  const folded = foldTick(history, { price: 105, time: 170_000 });

  expect(folded).toStrictEqual({
    interval: 60_000,
    asOf: 170_000,
    candles: [
      history.candles[0],
      history.candles[1],
      { time: 120_000, open: 102, high: 105, low: 101, close: 105 },
    ],
  });
  expect(folded.candles[0]).toBe(history.candles[0]);
  expect(folded.candles[1]).toBe(history.candles[1]);
});

test('a tick of the next interval opens the candle that holds it and the oldest drops out, so the history keeps its length', () => {
  const folded = foldTick(history, { price: 98, time: 190_000 });

  expect(folded).toStrictEqual({
    interval: 60_000,
    asOf: 190_000,
    candles: [
      history.candles[1],
      history.candles[2],
      { time: 180_000, open: 98, high: 98, low: 98, close: 98 },
    ],
  });
  expect(folded.candles[0]).toBe(history.candles[1]);
  expect(folded.candles[1]).toBe(history.candles[2]);
});

test("a tick no later than the history's asOf, which the history includes, changes nothing", () => {
  expect(foldTick(history, { price: 90, time: 150_000 })).toBe(history);
  expect(foldTick(history, { price: 90, time: 130_000 })).toBe(history);
});
