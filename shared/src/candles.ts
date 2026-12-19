import type { Candle } from './history';
import type { Tick } from './live';

// Applies a tick to the last candle of a history whose candles are `interval`
// milliseconds long, by the rule in docs/ARCHITECTURE.md, "Ticks". Returns
// the candle the tick belongs to:
// - a tick before `last.time + interval` belongs to the last candle: the
//   result has its time and open, the tick's price as close, and high and low
//   widened to it. The caller replaces the last candle with it;
// - a later tick opens the candle at `last.time + n × interval` that contains
//   it, with open, high, low and close at its price. The caller appends it.
// So the result's time tells which one happened. `last` is never changed.
//
// The tick must not be earlier than `last.time`. Callers ignore a tick that is
// not later than the history's `asOf`, which already includes it.
export function applyTick(
  last: Candle,
  interval: number,
  tick: Pick<Tick, 'price' | 'time'>,
): Candle {
  const { price, time } = tick;
  if (time < last.time + interval) {
    return {
      time: last.time,
      open: last.open,
      high: Math.max(last.high, price),
      low: Math.min(last.low, price),
      close: price,
    };
  }
  const n = Math.floor((time - last.time) / interval);
  return {
    time: last.time + n * interval,
    open: price,
    high: price,
    low: price,
    close: price,
  };
}
