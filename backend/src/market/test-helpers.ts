// Helpers of the market's tests, imported by tests only.
import {
  periodSchema,
  priceHistoryResponseSchema,
  type Asset,
  type Period,
  type PriceHistoryResponse,
  type Tick,
} from 'shared';
import { expect } from 'vitest';

import { createSimulatedMarket } from './simulated-market';
import type { AssetListing, MarketDataSource, SimulatedMarket } from './types';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

// Ten minutes before midnight UTC and off every candle boundary, so a short
// run crosses a boundary of every period.
export const START = Date.UTC(2026, 11, 20, 23, 50, 12, 345);

// The periods as the stage document sets them.
export const PERIOD_TABLE: Record<Period, { interval: number; count: number }> =
  {
    '1D': { interval: 5 * MINUTE, count: 288 },
    '1W': { interval: HOUR, count: 168 },
    '1M': { interval: 4 * HOUR, count: 180 },
    '3M': { interval: 12 * HOUR, count: 180 },
    '1Y': { interval: DAY, count: 365 },
  };

// A few assets across the range of prices and volatilities: a cheap, calm
// one, whose jitter is a single cent, a middling one and a dear, volatile one.
export const TEST_ASSETS: AssetListing[] = [
  {
    symbol: 'CALM',
    name: 'Calm',
    currency: 'USD',
    referencePrice: 25,
    volatility: 0.18,
  },
  {
    symbol: 'MID',
    name: 'Middling',
    currency: 'USD',
    referencePrice: 200,
    volatility: 0.3,
  },
  {
    symbol: 'WILD',
    name: 'Wild',
    currency: 'USD',
    referencePrice: 1500,
    volatility: 0.65,
  },
];

// A deterministic stand-in for `Math.random`, mulberry32: the same seed
// gives the same numbers in [0, 1).
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

// A market that starts at START, with a seeded random.
export function createTestMarket(
  assets: AssetListing[] = TEST_ASSETS,
): SimulatedMarket {
  return createSimulatedMarket({
    assets,
    now: () => START,
    random: seededRandom(1),
  });
}

// Advances the market from `from` to `to` as its timer would, a step at a
// time.
export function runMarket(
  market: SimulatedMarket,
  from: number,
  to: number,
  step = 20,
): void {
  for (let time = from + step; time < to; time += step) {
    market.advance(time);
  }
  market.advance(to);
}

// Every tick the market sends from now on, in the order it sends them.
export function collectTicks(market: MarketDataSource): Tick[] {
  const ticks: Tick[] = [];
  market.addTickListener((tick) => {
    ticks.push(tick);
  });
  return ticks;
}

export function assetOf(market: MarketDataSource, symbol: string): Asset {
  const asset = market.getAsset(symbol);
  if (asset === undefined) {
    throw new Error(`No asset ${symbol}`);
  }
  return asset;
}

export function historyOf(
  market: MarketDataSource,
  symbol: string,
  period: Period,
): PriceHistoryResponse {
  const history = market.getHistory(symbol, period);
  if (history === undefined) {
    throw new Error(`No history of ${symbol}`);
  }
  return history;
}

// The history of every period of every asset in TEST_ASSETS, as of now.
export function everyHistory(market: MarketDataSource) {
  return TEST_ASSETS.flatMap(({ symbol }) =>
    periodSchema.options.map((period) => ({
      symbol,
      period,
      history: historyOf(market, symbol, period),
    })),
  );
}

export function isWholeCents(price: number): boolean {
  return Math.round(price * 100) / 100 === price;
}

// Checks the rules every history keeps: the shared schema; the number of
// candles and the interval of the period; candles on multiples of the
// interval, each starting where the previous one ends; the last one holding
// `asOf`; every price positive and in whole cents, with the high and the low
// around the open and the close.
export function expectValidHistory(
  history: PriceHistoryResponse,
  period: Period,
): void {
  const { interval, count } = PERIOD_TABLE[period];
  const { candles, asOf } = history;
  const last = candles[candles.length - 1];

  expect(priceHistoryResponseSchema.parse(history)).toStrictEqual(history);
  expect(history.interval).toBe(interval);
  expect(candles).toHaveLength(count);
  expect(candles.filter((candle) => candle.time % interval !== 0)).toEqual([]);
  expect(
    candles.filter(
      (candle, index) =>
        index > 0 && candle.time !== candles[index - 1].time + interval,
    ),
  ).toEqual([]);
  expect(last.time).toBeLessThanOrEqual(asOf);
  expect(asOf).toBeLessThan(last.time + interval);
  expect(
    candles.filter(
      ({ open, high, low, close }) =>
        low > Math.min(open, close) || high < Math.max(open, close),
    ),
  ).toEqual([]);
  expect(
    candles
      .flatMap(({ open, high, low, close }) => [open, high, low, close])
      .filter((price) => price <= 0 || !isWholeCents(price)),
  ).toEqual([]);
}
