import { expect, test } from 'vitest';

import { pickCurrentPrice } from './utils';

// The price the asset came with over HTTP.
const answer = { price: 190, asOf: 1_000 };

test('with no tick, the current price is the HTTP price and there is no previous one', () => {
  expect(pickCurrentPrice(answer, undefined)).toStrictEqual({
    price: 190,
    time: 1_000,
  });
});

test("a ticker's first tick is the current price, and its previous price is the HTTP price when it differs", () => {
  expect(pickCurrentPrice(answer, { price: 191, time: 2_000 })).toStrictEqual({
    price: 191,
    time: 2_000,
    previousPrice: 190,
  });
  expect(pickCurrentPrice(answer, { price: 190, time: 2_000 })).toStrictEqual({
    price: 190,
    time: 2_000,
  });
});

test('a tick no later than the HTTP price is not the current price; an earlier one with another price is the previous price', () => {
  expect(pickCurrentPrice(answer, { price: 189, time: 1_000 })).toStrictEqual({
    price: 190,
    time: 1_000,
  });
  expect(pickCurrentPrice(answer, { price: 188, time: 500 })).toStrictEqual({
    price: 190,
    time: 1_000,
    previousPrice: 188,
  });
});

test("a tick after a tick: the previous price is the tick's previous", () => {
  expect(
    pickCurrentPrice(answer, {
      price: 192,
      time: 3_000,
      previous: { price: 191, time: 2_000 },
    }),
  ).toStrictEqual({ price: 192, time: 3_000, previousPrice: 191 });
});

test('a tick with the same price keeps the previous price', () => {
  // The store keeps the tick's previous across a tick of the same price.
  expect(
    pickCurrentPrice(answer, {
      price: 191,
      time: 3_000,
      previous: { price: 192, time: 2_000 },
    }),
  ).toStrictEqual({ price: 191, time: 3_000, previousPrice: 192 });
  // With no previous of its own, the HTTP price stays the previous.
  expect(pickCurrentPrice(answer, { price: 191, time: 3_000 })).toStrictEqual({
    price: 191,
    time: 3_000,
    previousPrice: 190,
  });
});

test("an HTTP answer that brings the tick's price, such as a refetch, keeps the tick's previous", () => {
  const tick = {
    price: 191,
    time: 2_000,
    previous: { price: 192, time: 1_500 },
  };
  expect(pickCurrentPrice({ price: 191, asOf: 2_000 }, tick)).toStrictEqual({
    price: 191,
    time: 2_000,
    previousPrice: 192,
  });
  expect(pickCurrentPrice({ price: 191, asOf: 2_500 }, tick)).toStrictEqual({
    price: 191,
    time: 2_500,
    previousPrice: 192,
  });
});

test('an HTTP answer later than the tick with another price is the current price, and the tick is its previous', () => {
  expect(
    pickCurrentPrice(
      { price: 193, asOf: 3_000 },
      { price: 191, time: 2_000, previous: { price: 192, time: 1_500 } },
    ),
  ).toStrictEqual({ price: 193, time: 3_000, previousPrice: 191 });
});

test("a tick's previous older than the HTTP price: the previous price is the HTTP price when it differs", () => {
  const tick = {
    price: 191,
    time: 2_000,
    previous: { price: 189, time: 500 },
  };
  expect(pickCurrentPrice(answer, tick)).toStrictEqual({
    price: 191,
    time: 2_000,
    previousPrice: 190,
  });
  // An HTTP price equal to the tick's is no change: the tick's previous is.
  expect(pickCurrentPrice({ price: 191, asOf: 1_000 }, tick)).toStrictEqual({
    price: 191,
    time: 2_000,
    previousPrice: 189,
  });
});
