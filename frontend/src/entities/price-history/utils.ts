import { applyTick, type PriceHistoryResponse, type Tick } from 'shared';

import type { PeriodChange } from './types';

/**
 * The history with the tick folded in, by docs/ARCHITECTURE.md, "Ticks": the
 * tick moves the last candle, or opens the next one, and then the oldest
 * drops out, so the history keeps its length. A tick no later than the
 * history's `asOf` is in it already: the same history comes back. The
 * unchanged candles keep their references.
 */
export function foldTick(
  history: PriceHistoryResponse,
  tick: Pick<Tick, 'price' | 'time'>,
): PriceHistoryResponse {
  const { interval, asOf, candles } = history;
  const last = candles.at(-1);
  // A history has at least one candle, by its schema.
  if (last === undefined || tick.time <= asOf) {
    return history;
  }
  const candle = applyTick(last, interval, tick);
  return {
    interval,
    asOf: tick.time,
    candles:
      candle.time === last.time
        ? [...candles.slice(0, -1), candle]
        : [...candles.slice(1), candle],
  };
}

export function periodChange(
  history: PriceHistoryResponse,
  price: number,
): PeriodChange {
  const open = history.candles[0].open;
  const amount = price - open;
  return { amount, ratio: amount / open };
}
