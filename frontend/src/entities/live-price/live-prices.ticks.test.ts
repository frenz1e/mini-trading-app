import { afterEach, expect, test, vi } from 'vitest';

import { PUBLISH_INTERVAL_MS } from './constants';
import { connectedClient } from './test-helpers';
import type { PricePoint } from './types';

afterEach(() => {
  vi.useRealTimers();
});

test('a subscriber gets every tick the client accepts at once, several within one store interval included; after unsubscribing it gets none; a plain hold works as before', async () => {
  const { socket, client } = connectedClient();
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'setTimeout'] });
  const latest = () => client.store.getState().prices.get('AAPL');
  const ticks: PricePoint[] = [];
  const subscription = client.subscribeToTicks('AAPL', (tick) => {
    ticks.push(tick);
  });
  client.hold('AAPL');
  await Promise.resolve();
  expect(socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL'] },
  ]);

  socket.receive({ symbol: 'AAPL', price: 190, time: 1_000 });
  socket.receive({ symbol: 'AAPL', price: 191, time: 1_100 });
  // The same price is a tick all the same.
  socket.receive({ symbol: 'AAPL', price: 191, time: 1_200 });
  // Twice and late: not accepted.
  socket.receive({ symbol: 'AAPL', price: 189, time: 1_200 });
  socket.receive({ symbol: 'AAPL', price: 188, time: 1_150 });
  socket.receive({ symbol: 'MSFT', price: 400, time: 1_300 });
  expect(ticks).toStrictEqual([
    { price: 190, time: 1_000 },
    { price: 191, time: 1_100 },
    { price: 191, time: 1_200 },
  ]);
  // The store takes the latest of them, on its own schedule.
  expect(latest()).toBeUndefined();
  vi.advanceTimersToNextFrame();
  expect(latest()).toStrictEqual({ price: 191, time: 1_200 });

  // The hold without a listener keeps the ticker and its prices.
  subscription.unsubscribe();
  await Promise.resolve();
  socket.receive({ symbol: 'AAPL', price: 192, time: 1_400 });
  vi.advanceTimersByTime(PUBLISH_INTERVAL_MS);
  vi.advanceTimersToNextFrame();
  expect(ticks).toHaveLength(3);
  expect(socket.sent).toHaveLength(1);
  expect(latest()).toStrictEqual({
    price: 192,
    time: 1_400,
    previous: { price: 191, time: 1_200 },
  });
});

test("the wait for a ticker's ticks ends with its first tick since the subscribe, a repeated one included, and at once while they flow; an unsubscribe or a drop starts it over, and an abort ends it with the signal's reason", async () => {
  // The waits are promises: a task on the real clock runs after them.
  const settled = () => new Promise((resolve) => setTimeout(resolve));
  const { socket, client } = connectedClient();
  const controller = new AbortController();
  const ended: string[] = [];
  const onDisconnect = vi.fn();
  const subscribe = () =>
    client.subscribeToTicks('AAPL', vi.fn(), onDisconnect);
  let subscription = subscribe();
  function wait(label: string) {
    subscription.waitUntilReady(controller.signal).then(
      () => ended.push(`${label} resolved`),
      (error: unknown) => ended.push(`${label} rejected: ${String(error)}`),
    );
  }

  // AAPL's latest tick, which the store keeps, comes again once its
  // subscribe is sent, as the server answers a subscribe.
  socket.receive({ symbol: 'AAPL', price: 190, time: 1_000 });
  wait('first');
  await settled();
  expect(socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL'] },
  ]);
  expect(ended).toStrictEqual([]);
  socket.receive({ symbol: 'AAPL', price: 190, time: 1_000 });
  await settled();
  expect(ended).toStrictEqual(['first resolved']);
  wait('flowing');
  await settled();
  expect(ended.at(-1)).toBe('flowing resolved');

  // Released, then held again in a later task: a new subscribe.
  subscription.unsubscribe();
  await settled();
  subscription = subscribe();
  wait('resubscribed');
  await settled();
  expect(socket.sent).toHaveLength(3);
  expect(ended.at(-1)).toBe('flowing resolved');
  socket.receive({ symbol: 'AAPL', price: 191, time: 2_000 });
  await settled();
  expect(ended.at(-1)).toBe('resubscribed resolved');

  // The new connection subscribes again: its own tick ends the wait.
  socket.drop();
  expect(onDisconnect).toHaveBeenCalledOnce();
  wait('reconnected');
  socket.open();
  await settled();
  expect(ended.at(-1)).toBe('resubscribed resolved');
  socket.receive({ symbol: 'AAPL', price: 191, time: 2_000 });
  await settled();
  expect(ended.at(-1)).toBe('reconnected resolved');

  socket.drop();
  wait('aborted');
  controller.abort(new Error('No longer wanted'));
  await settled();
  expect(ended.at(-1)).toBe('aborted rejected: Error: No longer wanted');
});
