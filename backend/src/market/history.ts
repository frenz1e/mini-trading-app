import {
  applyTick,
  periodSchema,
  type Candle,
  type Period,
  type Tick,
} from 'shared';

import { HISTORY_POINTS_PER_CANDLE, PERIODS } from './constants';
import { logPriceStep, tickPrice } from './price-model';
import type { AssetHistory, AssetListing } from './types';

// Adds a tick to the candles of a period by the shared rule: it updates the
// last candle or opens a new one, and a new candle makes the oldest drop out
// once the history holds its number of candles. The first tick opens the
// first candle, at the start of the interval that contains it.
export function addTick(
  candles: Candle[],
  period: Period,
  tick: Pick<Tick, 'price' | 'time'>,
): void {
  const { duration, interval } = PERIODS[period];
  const last = candles.at(-1);
  if (last === undefined) {
    const { price, time } = tick;
    candles.push({
      time: time - (time % interval),
      open: price,
      high: price,
      low: price,
      close: price,
    });
    return;
  }
  const candle = applyTick(last, interval, tick);
  if (candle.time === last.time) {
    candles[candles.length - 1] = candle;
    return;
  }
  candles.push(candle);
  if (candles.length > duration / interval) {
    candles.shift();
  }
}

// Generates an asset's history up to `now`, which becomes its latest tick.
// The price path runs from the start of the oldest candle of any period, the
// first 1Y candle, to `now`, and ends at the asset's reference price. Every
// point of it is a tick, jittered as a live one, and goes into the candles of
// every period whose history reaches back to it. The path is dropped once
// folded: only the candles and the latest price stay.
export function generateHistory(
  listing: AssetListing,
  now: number,
  minorUnits: number,
  random: () => number,
): { history: AssetHistory; price: number } {
  // Where each period's history starts, shortest period first.
  const windows = periodSchema.options.map((period) => ({
    period,
    start: firstCandleTime(now, period),
  }));
  const times = pathTimes(now, windows);

  // The walk starts at a log price of 0 and is then shifted to end at the
  // reference price.
  const logPrices = new Float64Array(times.length);
  for (let i = 1; i < times.length; i++) {
    const dt = times[i] - times[i - 1];
    logPrices[i] =
      logPrices[i - 1] + logPriceStep(listing.volatility, dt, random);
  }
  const shift = Math.log(listing.referencePrice) - logPrices[times.length - 1];

  const history: AssetHistory = {
    '1D': [],
    '1W': [],
    '1M': [],
    '3M': [],
    '1Y': [],
  };
  let price = 0;
  for (let i = 0; i < times.length; i++) {
    const latentPrice = Math.exp(logPrices[i] + shift);
    const tick = {
      price: tickPrice(latentPrice, minorUnits, random),
      time: times[i],
    };
    for (const { period, start } of windows) {
      // An older point would open a candle that drops out again.
      if (tick.time >= start) {
        addTick(history[period], period, tick);
      }
    }
    price = tick.price;
  }
  return { history, price };
}

// The times of the generated path, oldest first, the last one `now`, given
// where each period's history starts, shortest period first. A time takes
// the step of the shortest period whose history covers it: that period's
// interval divided by its points per candle. So every candle of every period
// gets at least its points, and a point lies at the start of each period's
// first candle.
function pathTimes(
  now: number,
  windows: readonly { period: Period; start: number }[],
): number[] {
  const times: number[] = [];
  const longestFirst = windows.toReversed();
  for (const [index, { period, start }] of longestFirst.entries()) {
    // A period's own span ends where the next shorter period's history
    // starts, the shortest period's at `now`.
    const end = longestFirst.at(index + 1)?.start ?? now;
    const step = PERIODS[period].interval / HISTORY_POINTS_PER_CANDLE[period];
    for (let time = start; time < end; time += step) {
      times.push(time);
    }
  }
  times.push(now);
  return times;
}

// The start of the first candle of a period's history whose last candle
// contains `time`.
export function firstCandleTime(time: number, period: Period): number {
  const { duration, interval } = PERIODS[period];
  return time - (time % interval) - duration + interval;
}
