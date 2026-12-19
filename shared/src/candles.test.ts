import { describe, expect, test } from 'vitest';

import { applyTick } from './candles';

const interval = 300_000;

const last = {
  time: 1_766_102_400_000,
  open: 189.1,
  high: 189.8,
  low: 188.9,
  close: 189.5,
};

describe('the tick → candle function', () => {
  test('a tick inside the last candle keeps its time and open, sets the close and widens the high', () => {
    const tick = { price: 190.25, time: last.time + 120_000 };

    expect(applyTick(last, interval, tick)).toStrictEqual({
      time: last.time,
      open: 189.1,
      high: 190.25,
      low: 188.9,
      close: 190.25,
    });
  });

  test('a tick inside the last candle widens the low', () => {
    const tick = { price: 188.4, time: last.time + interval - 1 };

    expect(applyTick(last, interval, tick)).toStrictEqual({
      time: last.time,
      open: 189.1,
      high: 189.8,
      low: 188.4,
      close: 188.4,
    });
  });

  test('a tick within the range of the last candle sets only the close', () => {
    const tick = { price: 189.2, time: last.time };

    expect(applyTick(last, interval, tick)).toStrictEqual({
      ...last,
      close: 189.2,
    });
  });

  test('a tick at exactly the end of the interval opens the next candle', () => {
    const tick = { price: 189.6, time: last.time + interval };

    expect(applyTick(last, interval, tick)).toStrictEqual({
      time: last.time + interval,
      open: 189.6,
      high: 189.6,
      low: 189.6,
      close: 189.6,
    });
  });

  test('a tick several intervals later opens the candle that contains it, at its start', () => {
    const tick = { price: 187.05, time: last.time + 3 * interval + 12_345 };

    expect(applyTick(last, interval, tick)).toStrictEqual({
      time: last.time + 3 * interval,
      open: 187.05,
      high: 187.05,
      low: 187.05,
      close: 187.05,
    });
  });

  test('the candle it was given is not changed', () => {
    const given = { ...last };

    applyTick(given, interval, { price: 195, time: last.time + 1_000 });
    applyTick(given, interval, { price: 180, time: last.time + interval });

    expect(given).toStrictEqual(last);
  });
});
