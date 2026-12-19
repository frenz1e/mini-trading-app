import { periodSchema, type Candle } from 'shared';
import { describe, expect, test } from 'vitest';

import {
  HOUR,
  MINUTE,
  PERIOD_TABLE,
  START,
  TEST_STOCKS,
  createTestMarket,
  everyHistory,
  expectValidHistory,
  historyOf,
  runMarket,
} from './test-helpers';
import type { MarketDataSource } from './types';

// The candle the shorter candles of its span make up.
function combined(parts: Candle[]): Candle {
  return {
    time: parts[0].time,
    open: parts[0].open,
    high: Math.max(...parts.map((part) => part.high)),
    low: Math.min(...parts.map((part) => part.low)),
    close: parts[parts.length - 1].close,
  };
}

describe('the history of every period', () => {
  const market = createTestMarket();
  const atStart = everyHistory(market);
  // Across midnight: four 5-minute boundaries, and one of every other period.
  runMarket(market, START, START + 20 * MINUTE);
  const later = everyHistory(market);

  test.each([
    { when: 'at the start', histories: atStart },
    { when: 'after the market ran past candle boundaries', histories: later },
  ])('keeps the rules of a history $when', ({ histories }) => {
    for (const { period, history } of histories) {
      expectValidHistory(history, period);
    }
  });

  test('a new candle makes the oldest one drop out', () => {
    for (const [index, { period, history }] of later.entries()) {
      const { interval } = PERIOD_TABLE[period];
      const opened = period === '1D' ? 4 : 1;

      expect(history.candles[0].time).toBe(
        atStart[index].history.candles[0].time + opened * interval,
      );
    }
  });

  test("changing a history that was handed out does not change the market's", () => {
    const handedOut = historyOf(market, 'MID', '1D');
    const copy = structuredClone(handedOut);

    handedOut.candles.pop();
    handedOut.candles[0].close = 1;

    expect(historyOf(market, 'MID', '1D')).toStrictEqual(copy);
  });
});

describe('the periods agree', () => {
  // Every candle of a longer period that lies within a shorter period's
  // history is made of the shorter candles it spans.
  function expectPeriodsAgree(market: MarketDataSource, symbol: string) {
    const periods = periodSchema.options;
    for (const [index, shorterPeriod] of periods.entries()) {
      const shorter = historyOf(market, symbol, shorterPeriod);
      const from = shorter.candles[0].time;
      for (const longerPeriod of periods.slice(index + 1)) {
        const longer = historyOf(market, symbol, longerPeriod);
        const within = longer.candles.filter((candle) => candle.time >= from);

        expect(within.length).toBeGreaterThan(0);
        for (const candle of within) {
          const parts = shorter.candles.filter(
            (part) =>
              part.time >= candle.time &&
              part.time < candle.time + longer.interval,
          );

          expect(combined(parts)).toStrictEqual(candle);
        }
      }
    }
  }

  test('at the start and after the market ran past candle boundaries', () => {
    const market = createTestMarket();
    for (const { symbol } of TEST_STOCKS) {
      expectPeriodsAgree(market, symbol);
    }

    runMarket(market, START, START + 20 * MINUTE);
    for (const { symbol } of TEST_STOCKS) {
      expectPeriodsAgree(market, symbol);
    }
  });
});

describe('a long run', () => {
  test('after more than a day every history still has the number of candles of its period and stays contiguous', () => {
    const market = createTestMarket([TEST_STOCKS[1]]);

    // In steps of half a second: late, but not stalled, so every tick that
    // came due is produced.
    runMarket(market, START, START + 25 * HOUR, 500);

    for (const period of periodSchema.options) {
      expectValidHistory(historyOf(market, 'MID', period), period);
    }
  });
});
