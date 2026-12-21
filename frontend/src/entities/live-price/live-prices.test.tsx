import { render } from '@testing-library/react';
import { StrictMode, useEffect } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { FakeSocket } from '@/test/fake-socket';

import { createLivePrices } from './live-prices';
import { PUBLISH_INTERVAL_MS } from './constants';
import { connectedClient } from './test-helpers';
import type { LivePrices, LivePricesState } from './types';

// Moves the clock past the store's interval and to the next frame, by when
// the client has moved the buffered ticks into the store.
function publish() {
  vi.advanceTimersByTime(PUBLISH_INTERVAL_MS);
  vi.advanceTimersToNextFrame();
}

// Every update of the client's store from now on.
function storeUpdates(client: LivePrices) {
  const updates: LivePricesState[] = [];
  client.store.subscribe((state) => {
    updates.push(state);
  });
  return updates;
}

// The client sends its changes in a microtask; one queued after it, as an
// `await` of this is, runs once they are sent.
function afterChanges(): Promise<void> {
  return Promise.resolve();
}

// Holds its ticker while mounted, as a screen's row does.
function Holder({ client, symbol }: { client: LivePrices; symbol: string }) {
  useEffect(() => client.hold(symbol), [client, symbol]);
  return null;
}

function Screen({
  client,
  symbols,
}: {
  client: LivePrices;
  symbols: string[];
}) {
  return (
    <>
      {symbols.map((symbol) => (
        <Holder key={symbol} client={client} symbol={symbol} />
      ))}
    </>
  );
}

beforeEach(() => {
  // A frame and the end of the store's interval come only when the test
  // advances to them.
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'setTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('a tick that passes its schema reaches the store; one that fails is dropped and logged, the connection stays, and the next valid one passes', () => {
  const { socket, client } = connectedClient();
  const consoleError = vi
    .spyOn(console, 'error')
    .mockImplementation(() => undefined);
  const prices = () => client.store.getState().prices;

  socket.receive({ symbol: 'AAPL', price: 190, time: 1_000 });
  publish();
  expect(prices().get('AAPL')).toStrictEqual({ price: 190, time: 1_000 });

  // Later than the stored price, but not a tick.
  socket.receive({ symbol: 'AAPL', price: -1, time: 3_000 });
  socket.receive({ symbol: 'AAPL', price: 191 });
  socket.receive('AAPL 191');
  publish();
  expect(consoleError).toHaveBeenCalledTimes(3);
  expect(prices().get('AAPL')).toStrictEqual({ price: 190, time: 1_000 });
  expect(client.store.getState().status).toBe('connected');

  socket.receive({ symbol: 'AAPL', price: 191, time: 2_000 });
  publish();
  expect(prices().get('AAPL')).toStrictEqual({
    price: 191,
    time: 2_000,
    previous: { price: 190, time: 1_000 },
  });
  expect(consoleError).toHaveBeenCalledTimes(3);
});

test('the store updates on the next frame after a quiet interval, and no sooner than the interval after its last update', () => {
  const { socket, client } = connectedClient();
  const latest = () => client.store.getState().prices.get('AAPL');

  socket.receive({ symbol: 'AAPL', price: 190, time: 1_000 });
  vi.advanceTimersToNextFrame();
  expect(latest()?.price).toBe(190);

  // Within the interval: the tick waits for its end.
  socket.receive({ symbol: 'AAPL', price: 191, time: 1_100 });
  vi.advanceTimersByTime(PUBLISH_INTERVAL_MS - 50);
  expect(latest()?.price).toBe(190);
  vi.advanceTimersByTime(50);
  vi.advanceTimersToNextFrame();
  expect(latest()?.price).toBe(191);

  // After a quiet interval: the next frame.
  vi.advanceTimersByTime(1_000);
  socket.receive({ symbol: 'AAPL', price: 192, time: 1_200 });
  vi.advanceTimersToNextFrame();
  expect(latest()?.price).toBe(192);
});

test('the ticks within one interval make one store update with the latest price of each ticker, and keep the objects of the tickers they do not change', () => {
  const { socket, client } = connectedClient();
  const prices = () => client.store.getState().prices;
  socket.receive({ symbol: 'MSFT', price: 400, time: 1_000 });
  socket.receive({ symbol: 'AAPL', price: 190, time: 1_000 });
  publish();
  const microsoft = prices().get('MSFT');
  const updates = storeUpdates(client);

  socket.receive({ symbol: 'AAPL', price: 191, time: 1_100 });
  socket.receive({ symbol: 'GOOG', price: 150, time: 1_100 });
  socket.receive({ symbol: 'AAPL', price: 192, time: 1_200 });
  expect(updates).toHaveLength(0);
  publish();

  expect(updates).toHaveLength(1);
  expect(prices()).toStrictEqual(
    new Map([
      ['MSFT', { price: 400, time: 1_000 }],
      [
        'AAPL',
        { price: 192, time: 1_200, previous: { price: 190, time: 1_000 } },
      ],
      ['GOOG', { price: 150, time: 1_100 }],
    ]),
  );
  expect(prices().get('MSFT')).toBe(microsoft);

  // An interval with no ticks updates nothing.
  publish();
  expect(updates).toHaveLength(1);
});

test('a tick no later than the latest known price changes nothing, whether that price is buffered or stored', () => {
  const { socket, client } = connectedClient();
  const latest = () => client.store.getState().prices.get('AAPL');
  socket.receive({ symbol: 'AAPL', price: 190, time: 2_000 });
  publish();
  const updates = storeUpdates(client);

  // Stored at 2000.
  socket.receive({ symbol: 'AAPL', price: 189, time: 2_000 });
  socket.receive({ symbol: 'AAPL', price: 188, time: 1_500 });
  publish();
  expect(updates).toHaveLength(0);
  expect(latest()).toStrictEqual({ price: 190, time: 2_000 });

  // Buffered at 3000.
  socket.receive({ symbol: 'AAPL', price: 191, time: 3_000 });
  socket.receive({ symbol: 'AAPL', price: 187, time: 3_000 });
  socket.receive({ symbol: 'AAPL', price: 186, time: 2_500 });
  publish();
  expect(updates).toHaveLength(1);
  expect(latest()).toStrictEqual({
    price: 191,
    time: 3_000,
    previous: { price: 190, time: 2_000 },
  });
});

test("the store keeps with each ticker's latest tick the latest earlier point with another price: none for the first tick, kept across ticks of the same price, and taken from the store, not from the ticks coalesced within an interval", () => {
  const { socket, client } = connectedClient();
  const latest = () => client.store.getState().prices.get('AAPL');
  function tickAt(price: number, time: number) {
    socket.receive({ symbol: 'AAPL', price, time });
  }

  tickAt(190, 1_000);
  publish();
  expect(latest()).toStrictEqual({ price: 190, time: 1_000 });

  // The same price: still nothing earlier with another price.
  tickAt(190, 1_100);
  publish();
  expect(latest()).toStrictEqual({ price: 190, time: 1_100 });

  tickAt(191, 1_200);
  publish();
  expect(latest()).toStrictEqual({
    price: 191,
    time: 1_200,
    previous: { price: 190, time: 1_100 },
  });

  tickAt(191, 1_300);
  publish();
  expect(latest()).toStrictEqual({
    price: 191,
    time: 1_300,
    previous: { price: 190, time: 1_100 },
  });

  // Within one interval, 192 then back to the stored price: the same price
  // as the store's, so the previous stays.
  tickAt(192, 1_400);
  tickAt(191, 1_500);
  publish();
  expect(latest()).toStrictEqual({
    price: 191,
    time: 1_500,
    previous: { price: 190, time: 1_100 },
  });

  // Within one interval, 193 then 194: the previous is the stored point,
  // the price the screen showed, not the coalesced 193.
  tickAt(193, 1_600);
  tickAt(194, 1_700);
  publish();
  expect(latest()).toStrictEqual({
    price: 194,
    time: 1_700,
    previous: { price: 191, time: 1_500 },
  });
});

test('two holders of one ticker send one subscribe; the first release sends nothing, the last sends unsubscribe, and releasing twice sends nothing more', async () => {
  const { socket, client } = connectedClient();

  const releaseFirst = client.hold('AAPL');
  const releaseSecond = client.hold('AAPL');
  await afterChanges();
  expect(socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL'] },
  ]);

  releaseFirst();
  await afterChanges();
  releaseFirst();
  await afterChanges();
  expect(socket.sent).toHaveLength(1);

  releaseSecond();
  await afterChanges();
  expect(socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL'] },
    { event: 'unsubscribe', symbols: ['AAPL'] },
  ]);

  releaseSecond();
  await afterChanges();
  expect(socket.sent).toHaveLength(2);

  // An old release does not end a new hold of the same ticker.
  client.hold('AAPL');
  await afterChanges();
  releaseFirst();
  releaseSecond();
  await afterChanges();
  expect(socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL'] },
    { event: 'unsubscribe', symbols: ['AAPL'] },
    { event: 'subscribe', symbols: ['AAPL'] },
  ]);
});

test('the changes of one task go out as one subscribe and one unsubscribe; a StrictMode remount sends nothing extra, and switching from the list to AAPL leaves AAPL subscribed', async () => {
  const { socket, client } = connectedClient();
  const releaseApple = client.hold('AAPL');
  const releaseMicrosoft = client.hold('MSFT');
  await afterChanges();

  releaseMicrosoft();
  client.hold('GOOG');
  client.hold('TSLA');
  releaseApple();
  await afterChanges();
  expect(socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL', 'MSFT'] },
    { event: 'subscribe', symbols: ['GOOG', 'TSLA'] },
    { event: 'unsubscribe', symbols: ['AAPL', 'MSFT'] },
  ]);

  // StrictMode mounts each holder, unmounts it and mounts it again.
  const screens = connectedClient();
  const { rerender } = render(
    <StrictMode>
      <Screen
        key="list"
        client={screens.client}
        symbols={['AAPL', 'MSFT', 'GOOG']}
      />
    </StrictMode>,
  );
  await afterChanges();
  expect(screens.socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL', 'MSFT', 'GOOG'] },
  ]);

  rerender(
    <StrictMode>
      <Screen key="detail" client={screens.client} symbols={['AAPL']} />
    </StrictMode>,
  );
  await afterChanges();
  expect(screens.socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL', 'MSFT', 'GOOG'] },
    { event: 'unsubscribe', symbols: ['MSFT', 'GOOG'] },
  ]);
});

test("while disconnected nothing is sent, and a drop empties Socket.IO's send buffer; on connect everything wanted goes out in one subscribe", async () => {
  const socket = new FakeSocket();
  const client = createLivePrices(socket);

  client.hold('AAPL');
  const releaseMicrosoft = client.hold('MSFT');
  await afterChanges();
  expect(socket.sendBuffer).toStrictEqual([]);

  socket.open();
  expect(socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL', 'MSFT'] },
  ]);

  // The server forgets the subscriptions of a connection that drops.
  socket.drop();
  releaseMicrosoft();
  client.hold('GOOG');
  await afterChanges();
  expect(socket.sendBuffer).toStrictEqual([]);

  socket.open();
  expect(socket.sent).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL', 'MSFT'] },
    { event: 'subscribe', symbols: ['AAPL', 'GOOG'] },
  ]);

  // A subscribe emitted while the ping is overdue waits in the send buffer,
  // and its ticker is released before the reconnect.
  socket.expirePing();
  const releaseTesla = client.hold('TSLA');
  await afterChanges();
  expect(socket.sendBuffer).toHaveLength(1);
  socket.drop();
  expect(socket.sendBuffer).toStrictEqual([]);
  releaseTesla();
  await afterChanges();

  socket.open();
  expect(socket.sent.slice(2)).toStrictEqual([
    { event: 'subscribe', symbols: ['AAPL', 'GOOG'] },
  ]);
});

test('the status goes from connecting to connected, to disconnected on a drop and on a failed first connect, and back to connected', () => {
  const socket = new FakeSocket();
  const client = createLivePrices(socket);
  const status = () => client.store.getState().status;

  expect(status()).toBe('connecting');
  client.connect();
  expect(socket.connectCalls).toBe(1);
  expect(status()).toBe('connecting');
  socket.open();
  expect(status()).toBe('connected');
  socket.drop();
  expect(status()).toBe('disconnected');
  // Every failed attempt to reconnect.
  socket.failToConnect();
  expect(status()).toBe('disconnected');
  socket.open();
  expect(status()).toBe('connected');

  const failing = new FakeSocket();
  const failingClient = createLivePrices(failing);
  failingClient.connect();
  failing.failToConnect();
  expect(failingClient.store.getState().status).toBe('disconnected');
  failing.open();
  expect(failingClient.store.getState().status).toBe('connected');
});
