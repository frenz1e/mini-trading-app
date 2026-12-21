import type { AreaData, UTCTimestamp } from 'lightweight-charts';
import type { Candle } from 'shared';

import type { Trend } from './types';

// A candle as a point of the line: its close, at its start in UTC seconds.
export function toPoint(candle: Candle): AreaData {
  // UTCTimestamp is the library's nominal type for seconds, which its
  // documentation makes from a number with a cast.
  return { time: (candle.time / 1000) as UTCTimestamp, value: candle.close };
}

/**
 * The point the chart updates by itself to go from the `drawn` candles to
 * the `next` ones: the last, when it is the only one replaced and keeps its
 * time, as after a tick within its interval. Otherwise undefined, and the
 * chart draws `next` anew: after a tick that opens a point and drops the
 * oldest, or a fresh history that changed an earlier point. A history keeps
 * its length, and a candle its object while it does not change, so they
 * compare by reference.
 */
export function lastPointToUpdate(
  drawn: readonly Candle[],
  next: readonly Candle[],
): Candle | undefined {
  const last = next.length - 1;
  if (
    drawn.length === 0 ||
    drawn.length !== next.length ||
    next[last].time !== drawn[last].time ||
    next.some((candle, index) => index < last && candle !== drawn[index])
  ) {
    return undefined;
  }
  return next[last];
}

// Prices come rounded to the currency's minor unit, so a price at the open
// gives an amount of exactly zero: flat.
export function trendOf(amount: number): Trend {
  if (amount > 0) {
    return 'up';
  }
  if (amount < 0) {
    return 'down';
  }
  return 'flat';
}
