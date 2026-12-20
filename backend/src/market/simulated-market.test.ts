import {
  applyTick,
  assetListResponseSchema,
  periodSchema,
  type Tick,
} from 'shared';
import { describe, expect, onTestFinished, test, vi } from 'vitest';

import { ASSETS } from './constants';
import { createSimulatedMarket } from './simulated-market';
import {
  DAY,
  HOUR,
  MINUTE,
  START,
  TEST_ASSETS,
  assetOf,
  collectTicks,
  createTestMarket,
  everyHistory,
  expectValidHistory,
  historyOf,
  isWholeCents,
  runMarket,
  seededRandom,
} from './test-helpers';

// The times of one asset's ticks, oldest first.
function timesOf(ticks: Tick[], symbol: string): number[] {
  return ticks
    .filter((tick) => tick.symbol === symbol)
    .map((tick) => tick.time);
}

// The gaps between consecutive times.
function gaps(times: number[]): number[] {
  return times.slice(1).map((time, index) => time - times[index]);
}

// The times of the ticks a stall shorter than a year sends, by the rule: one
// at the start of every 5-minute candle strictly between the candle of the
// latest tick, at `asOf`, and the candle of `to`, then one at `to`.
function stallTimes(asOf: number, to: number): number[] {
  const interval = 5 * MINUTE;
  const times: number[] = [];
  for (
    let time = asOf - (asOf % interval) + interval;
    time < to - (to % interval);
    time += interval
  ) {
    times.push(time);
  }
  times.push(to);
  return times;
}

describe('the assets', () => {
  const market = createSimulatedMarket({
    assets: ASSETS,
    now: () => START,
    random: seededRandom(2),
  });
  const assets = market.getAssets();

  test('100 assets with unique tickers, all in USD, in the shape of the shared schema', () => {
    expect(assets).toHaveLength(100);
    expect(new Set(assets.map((asset) => asset.symbol)).size).toBe(100);
    expect(assets.filter((asset) => asset.currency !== 'USD')).toEqual([]);
    expect(assetListResponseSchema.parse({ assets })).toStrictEqual({
      assets,
    });
  });

  test('each starts at its reference price give or take its jitter, in whole cents, as of the start', () => {
    for (const { symbol, referencePrice } of ASSETS) {
      const asset = assetOf(market, symbol);
      const cents = referencePrice * 100;
      const jitter = Math.max(1, Math.round((cents * 1.5) / 10_000));

      expect(asset.asOf).toBe(START);
      expect(isWholeCents(asset.price)).toBe(true);
      expect(
        Math.abs(Math.round(asset.price * 100) - cents),
      ).toBeLessThanOrEqual(jitter);
    }
  });

  test('a ticker matches exactly, and an unknown one has no asset and no history', () => {
    expect(market.getAsset('BRK.B')).toMatchObject({
      symbol: 'BRK.B',
      name: 'Berkshire Hathaway (Class B)',
    });
    expect(market.getAsset('brk.b')).toBeUndefined();
    expect(market.getHistory('brk.b', '1D')).toBeUndefined();
    expect(market.getAsset('XYZ')).toBeUndefined();
    expect(market.getHistory('XYZ', '1Y')).toBeUndefined();
  });
});

describe('the history and the live prices agree', () => {
  test("in every period the close of the last candle is the asset's price and asOf its asOf", () => {
    const market = createTestMarket();
    const check = () => {
      for (const { symbol, history } of everyHistory(market)) {
        const asset = assetOf(market, symbol);
        expect(history.candles.at(-1)?.close).toBe(asset.price);
        expect(history.asOf).toBe(asset.asOf);
      }
    };

    check();
    runMarket(market, START, START + 20 * MINUTE);
    check();
  });

  test('a history fetched earlier, with every tick sent since applied, equals one fetched later over the candles both hold', () => {
    const market = createTestMarket();
    const earlier = everyHistory(market);
    const ticks = collectTicks(market);

    // Across midnight, with a stall of an hour on the way.
    runMarket(market, START, START + 10 * MINUTE);
    market.advance(START + 70 * MINUTE);
    runMarket(market, START + 70 * MINUTE, START + 80 * MINUTE);

    for (const { symbol, period, history } of earlier) {
      const candles = [...history.candles];
      for (const tick of ticks) {
        if (tick.symbol !== symbol || tick.time <= history.asOf) {
          continue;
        }
        const last = candles[candles.length - 1];
        const candle = applyTick(last, history.interval, tick);
        if (candle.time === last.time) {
          candles[candles.length - 1] = candle;
        } else {
          candles.push(candle);
        }
      }
      const later = historyOf(market, symbol, period);
      const first = later.candles[0].time;

      expect(candles.filter((candle) => candle.time >= first)).toStrictEqual(
        later.candles,
      );
    }
  });
});

describe('live ticks', () => {
  test('in any second each asset sends at least 5 ticks, 100–180 ms apart, with strictly increasing times', () => {
    const market = createTestMarket();
    const ticks = collectTicks(market);
    const end = START + MINUTE;

    runMarket(market, START, end);

    for (const { symbol } of TEST_ASSETS) {
      const times = timesOf(ticks, symbol);

      // The first live tick follows the latest tick of the history.
      expect(
        gaps([START, ...times]).filter((gap) => gap < 100 || gap > 180),
      ).toEqual([]);
      for (let second = START; second + 1000 <= end; second += 1000) {
        expect(
          times.filter((time) => time >= second && time < second + 1000).length,
        ).toBeGreaterThanOrEqual(5);
      }
    }
  });

  test("most of an asset's ticks change its price", () => {
    const market = createTestMarket();
    const atStart = market.getAssets();
    const ticks = collectTicks(market);

    runMarket(market, START, START + MINUTE);

    for (const asset of atStart) {
      const prices = [
        asset.price,
        ...ticks
          .filter((tick) => tick.symbol === asset.symbol)
          .map((tick) => tick.price),
      ];
      const changed = prices.filter(
        (price, index) => index > 0 && price !== prices[index - 1],
      );

      expect(changed.length / (prices.length - 1)).toBeGreaterThan(0.5);
    }
  });

  test('a listener that was removed gets nothing more, while the others go on', () => {
    const market = createTestMarket();
    const kept = collectTicks(market);
    const removed: Tick[] = [];
    const remove = market.addTickListener((tick) => {
      removed.push(tick);
    });

    runMarket(market, START, START + 1000);
    const received = removed.length;
    const keptBefore = kept.length;
    remove();
    runMarket(market, START + 1000, START + 2000);

    expect(received).toBeGreaterThan(0);
    expect(removed).toHaveLength(received);
    expect(kept.length).toBeGreaterThan(keptBefore);
  });

  test('after a listener throws, the next advance goes on with the schedule, a tick never repeating its time', () => {
    const market = createTestMarket([TEST_ASSETS[0]]);
    const ticks = collectTicks(market);
    let thrown = false;
    market.addTickListener(() => {
      if (!thrown) {
        thrown = true;
        throw new Error('A listener failed');
      }
    });

    expect(() => {
      market.advance(START + 200);
    }).toThrow('A listener failed');
    runMarket(market, START + 200, START + 2000);

    expect(
      gaps([START, ...timesOf(ticks, 'CALM')]).filter(
        (gap) => gap < 100 || gap > 180,
      ),
    ).toEqual([]);
  });

  test('after a listener throws during a stall, the next advance goes on with the fill, so no candle is empty', () => {
    const market = createTestMarket([TEST_ASSETS[0]]);
    const ticks = collectTicks(market);
    let calls = 0;
    market.addTickListener(() => {
      calls += 1;
      if (calls === 3) {
        throw new Error('A listener failed');
      }
    });
    const to = START + HOUR;

    expect(() => {
      market.advance(to);
    }).toThrow('A listener failed');
    market.advance(to + 20);

    expect(timesOf(ticks, 'CALM')).toStrictEqual(stallTimes(START, to + 20));
    for (const period of periodSchema.options) {
      expectValidHistory(historyOf(market, 'CALM', period), period);
    }
  });

  test('the started timer makes ticks flow, and stopping it stops them', () => {
    vi.useFakeTimers({ now: START });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const market = createSimulatedMarket({
      assets: TEST_ASSETS,
      now: () => Date.now(),
      random: seededRandom(6),
    });
    const ticks = collectTicks(market);

    const stop = market.start();
    vi.advanceTimersByTime(1000);

    for (const { symbol } of TEST_ASSETS) {
      expect(timesOf(ticks, symbol).length).toBeGreaterThanOrEqual(5);
    }

    stop();
    const sent = ticks.length;
    vi.advanceTimersByTime(1000);

    expect(ticks).toHaveLength(sent);
  });
});

describe('a stall', () => {
  test('a timer late by up to a second still sends every tick that came due', () => {
    const market = createTestMarket();
    const ticks = collectTicks(market);
    const to = START + 1100;

    market.advance(to);

    for (const { symbol } of TEST_ASSETS) {
      const times = [START, ...timesOf(ticks, symbol)];

      expect(gaps(times).filter((gap) => gap < 100 || gap > 180)).toEqual([]);
      expect(to - times[times.length - 1]).toBeLessThan(180);
    }
  });

  test('an hour at once sends one tick at the start of every 5-minute candle in between and one at the new time', () => {
    const market = createTestMarket();
    runMarket(market, START, START + 1000);
    const before = market.getAssets();
    const ticks = collectTicks(market);
    const to = START + 1000 + HOUR;

    market.advance(to);

    for (const { symbol, asOf } of before) {
      const expected = stallTimes(asOf, to);

      // 23:55 to 00:45, then the new time.
      expect(expected).toHaveLength(12);
      expect(timesOf(ticks, symbol)).toStrictEqual(expected);
    }
  });

  test('a stall just over a second inside one 5-minute candle sends one tick, at the new time, then the usual rate', () => {
    const market = createTestMarket();
    const ticks = collectTicks(market);
    // The first tick is due 100–180 ms after the start, so 1.32–1.4 s before
    // `to`, in the same 5-minute candle.
    const to = START + 1500;

    market.advance(to);

    for (const { symbol } of TEST_ASSETS) {
      expect(timesOf(ticks, symbol)).toStrictEqual([to]);
    }

    runMarket(market, to, to + 2000);

    for (const { symbol } of TEST_ASSETS) {
      const times = timesOf(ticks, symbol);

      expect(times.length).toBeGreaterThan(10);
      expect(gaps(times).filter((gap) => gap < 100 || gap > 180)).toEqual([]);
    }
  });

  test('a stall longer than the 1D history sends one tick per skipped 5-minute candle and keeps every history valid', () => {
    const market = createTestMarket();
    const ticks = collectTicks(market);
    const to = START + 2 * DAY;

    market.advance(to);

    for (const { symbol } of TEST_ASSETS) {
      expect(timesOf(ticks, symbol)).toStrictEqual(stallTimes(START, to));
      for (const period of periodSchema.options) {
        expectValidHistory(historyOf(market, symbol, period), period);
      }
    }
  });

  test('a stall longer than a year sends a tick per 5-minute candle of the 1Y history at most, and keeps every history valid', () => {
    const market = createTestMarket([TEST_ASSETS[0]]);
    const ticks = collectTicks(market);
    const to = START + 400 * DAY;

    market.advance(to);

    const times = ticks.map((tick) => tick.time);
    const firstYearCandle = historyOf(market, 'CALM', '1Y').candles[0].time;
    // From the first 1Y candle on, one tick at the start of each 5-minute
    // candle, then the one at `to`.
    expect(times[0]).toBe(firstYearCandle);
    expect(times.at(-1)).toBe(to);
    expect(
      gaps(times.slice(0, -1)).filter((gap) => gap !== 5 * MINUTE),
    ).toEqual([]);
    expect(times.length).toBeLessThanOrEqual(365 * 288 + 1);
    for (const period of periodSchema.options) {
      expectValidHistory(historyOf(market, 'CALM', period), period);
    }
  });

  test('after the stall no candle is empty, and the ticks come at the usual rate again', () => {
    const market = createTestMarket();
    const to = START + HOUR;
    market.advance(to);
    const ticks = collectTicks(market);

    runMarket(market, to, to + 2000);

    for (const { symbol } of TEST_ASSETS) {
      for (const period of periodSchema.options) {
        expectValidHistory(historyOf(market, symbol, period), period);
      }
      const times = [to, ...timesOf(ticks, symbol)];

      expect(times.length).toBeGreaterThan(10);
      expect(gaps(times).filter((gap) => gap < 100 || gap > 180)).toEqual([]);
    }
  });
});
