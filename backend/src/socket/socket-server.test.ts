import { lookup } from 'node:dns/promises';

import type { FastifyServerOptions } from 'fastify';
import { tickSchema, type Subscription, type Tick } from 'shared';
import { io, type Socket } from 'socket.io-client';
import { expect, onTestFinished, test } from 'vitest';

import { buildApp } from '@/app';
import {
  START,
  assetOf,
  collectTicks,
  createTestMarket,
  runMarket,
} from '@/market/test-helpers';
import type { MarketDataSource } from '@/market/types';
import { APP_TEST_ASSETS, captureLogs } from '@/test-helpers';

// The market advances only when a test advances it, so a client gets no tick
// a test does not cause. A test waits for the latest tick of an asset it
// subscribes to: the server sends a connection's messages in order, so every
// tick sent before has arrived by then.

// The app on a market of its own, at START until the test advances it,
// listening on a free port.
async function startServer(options?: FastifyServerOptions, host = '127.0.0.1') {
  const market = createTestMarket(APP_TEST_ASSETS);
  const app = buildApp(market, options);
  onTestFinished(() => app.close());
  const url = await app.listen({ port: 0, host });
  return { app, market, url };
}

// A client of its own, over one transport and with no reconnect: a test
// connects again by hand.
function createClient(
  url: string,
  transport: 'websocket' | 'polling' = 'websocket',
) {
  const client = io(url, {
    path: '/api/socket',
    transports: [transport],
    reconnection: false,
    forceNew: true,
  });
  onTestFinished(() => {
    client.disconnect();
  });
  return client;
}

// A client connected over WebSocket.
async function connect(url: string) {
  const client = createClient(url);
  await connected(client);
  return client;
}

function connected(client: Socket): Promise<void> {
  return new Promise((resolve, reject) => {
    client.once('connect', () => {
      resolve();
    });
    client.once('connect_error', reject);
  });
}

function disconnection(client: Socket): Promise<void> {
  return new Promise((resolve) => {
    client.once('disconnect', () => {
      resolve();
    });
  });
}

// Every tick the client receives from now on, as it came.
function receivedTicks(client: Socket): unknown[] {
  const ticks: unknown[] = [];
  client.on('tick', (tick: unknown) => {
    ticks.push(tick);
  });
  return ticks;
}

function parseTicks(ticks: unknown[]): Tick[] {
  return ticks.map((tick) => tickSchema.parse(tick));
}

// The next tick of the asset the client receives.
function nextTickOf(client: Socket, symbol: string): Promise<Tick> {
  return new Promise((resolve) => {
    const listener = (message: unknown) => {
      const result = tickSchema.safeParse(message);
      if (result.success && result.data.symbol === symbol) {
        client.off('tick', listener);
        resolve(result.data);
      }
    };
    client.on('tick', listener);
  });
}

function subscribe(client: Socket, symbols: string[]): void {
  client.emit('subscribe', { symbols } satisfies Subscription);
}

function unsubscribe(client: Socket, symbols: string[]): void {
  client.emit('unsubscribe', { symbols } satisfies Subscription);
}

// Subscribes the client to known assets it is not subscribed to and waits
// for their latest ticks.
function subscribed(client: Socket, symbols: string[]): Promise<Tick[]> {
  const latest = Promise.all(
    symbols.map((symbol) => nextTickOf(client, symbol)),
  );
  subscribe(client, symbols);
  return latest;
}

// The tick a subscription to the asset starts with.
function latestTick(market: MarketDataSource, symbol: string): Tick {
  const { price, asOf } = assetOf(market, symbol);
  return { symbol, price, time: asOf };
}

test('a client subscribed to two assets gets their latest ticks at once, then their ticks as the market advances, and no others', async () => {
  const { market, url } = await startServer();
  const client = await connect(url);
  const received = receivedTicks(client);

  await subscribed(client, ['CALM', 'MID']);
  const latest = [latestTick(market, 'CALM'), latestTick(market, 'MID')];
  const sent = collectTicks(market);
  runMarket(market, START, START + 1000);
  await subscribed(client, ['WILD']);

  const ticks = parseTicks(received);
  const live = sent.filter(
    ({ symbol }) => symbol === 'CALM' || symbol === 'MID',
  );
  expect(new Set(live.map(({ symbol }) => symbol))).toStrictEqual(
    new Set(['CALM', 'MID']),
  );
  expect(ticks).toStrictEqual([...latest, ...live, latestTick(market, 'WILD')]);
  for (const symbol of ['CALM', 'MID']) {
    const times = ticks
      .filter((tick) => tick.symbol === symbol)
      .map(({ time }) => time);
    expect(
      times.filter((time, index) => index > 0 && time <= times[index - 1]),
    ).toEqual([]);
  }
});

test('a repeated subscription sends no tick again, and unsubscribing stops the ticks of its assets only', async () => {
  const { market, url } = await startServer();
  const client = await connect(url);
  const received = receivedTicks(client);

  // Again, and twice in one message.
  subscribe(client, ['CALM']);
  subscribe(client, ['CALM']);
  subscribe(client, ['MID', 'MID']);
  await subscribed(client, ['WILD']);

  expect(parseTicks(received)).toStrictEqual(
    ['CALM', 'MID', 'WILD'].map((symbol) => latestTick(market, symbol)),
  );

  const since = received.length;
  unsubscribe(client, ['MID']);
  // An asset the client is not subscribed to.
  unsubscribe(client, ['BRK.B']);
  await subscribed(client, ['BRK.B']);
  const latestBrk = latestTick(market, 'BRK.B');
  const sent = collectTicks(market);
  runMarket(market, START, START + 1000);
  // MID's latest tick again: the client was no longer subscribed to it.
  await subscribed(client, ['MID']);

  // MID did tick while the client was not subscribed to it.
  expect(sent.map(({ symbol }) => symbol)).toContain('MID');
  expect(parseTicks(received.slice(since))).toStrictEqual([
    latestBrk,
    ...sent.filter(({ symbol }) => symbol !== 'MID'),
    latestTick(market, 'MID'),
  ]);
});

test('a message that fails its schema or names an unknown ticker gets no tick and no error, and the connection then subscribes as usual', async () => {
  const logs = captureLogs();
  const { market, url } = await startServer({ logger: logs.logger });
  const client = await connect(url);
  const received = receivedTicks(client);
  // Every event that reaches the client, Socket.IO's own aside.
  const events: string[] = [];
  client.onAny((event: string) => {
    events.push(event);
  });

  client.emit('subscribe');
  client.emit('subscribe', { symbols: 'CALM' });
  client.emit('subscribe', { symbols: ['CALM', ''] });
  client.emit('subscribe', { symbols: ['CALM', 42] });
  client.emit('unsubscribe', 'CALM');
  subscribe(client, ['XYZ', 'brk.b']);
  await subscribed(client, ['MID']);

  expect(events).toStrictEqual(['tick']);
  expect(parseTicks(received)).toStrictEqual([latestTick(market, 'MID')]);
  expect(client.connected).toBe(true);
  expect(
    logs.entries.filter(
      ({ msg }) => msg === 'Ignored a socket message that fails its schema',
    ),
  ).toHaveLength(5);
});

test('two clients get the ticks of their own subscriptions only, and a client that connects again gets no ticks until it subscribes', async () => {
  const { market, url } = await startServer();
  const first = await connect(url);
  const second = await connect(url);
  const firstReceived = receivedTicks(first);
  const secondReceived = receivedTicks(second);

  await subscribed(first, ['CALM']);
  await subscribed(second, ['MID']);
  const latestCalm = latestTick(market, 'CALM');
  const latestMid = latestTick(market, 'MID');
  const sent = collectTicks(market);
  runMarket(market, START, START + 1000);
  await subscribed(first, ['WILD']);
  await subscribed(second, ['WILD']);

  const latestWild = latestTick(market, 'WILD');
  expect(parseTicks(firstReceived)).toStrictEqual([
    latestCalm,
    ...sent.filter(({ symbol }) => symbol === 'CALM'),
    latestWild,
  ]);
  expect(parseTicks(secondReceived)).toStrictEqual([
    latestMid,
    ...sent.filter(({ symbol }) => symbol === 'MID'),
    latestWild,
  ]);

  const dropped = disconnection(first);
  first.disconnect();
  await dropped;
  const reconnected = connected(first);
  first.connect();
  await reconnected;
  const since = firstReceived.length;
  const sentSince = sent.length;
  runMarket(market, START + 1000, START + 2000);
  await subscribed(first, ['MID']);

  // CALM, which the client followed before it dropped, did tick.
  expect(sent.slice(sentSince).map(({ symbol }) => symbol)).toContain('CALM');
  expect(parseTicks(firstReceived.slice(since))).toStrictEqual([
    latestTick(market, 'MID'),
  ]);
});

test('the app closes with two clients connected, and disconnects both', async () => {
  const { app, url } = await startServer();
  const clients = [await connect(url), await connect(url)];
  const disconnected = Promise.all(clients.map(disconnection));

  await app.close();
  await disconnected;

  expect(clients.map((client) => client.connected)).toStrictEqual([
    false,
    false,
  ]);
});

test("the socket's handshake announces a ping interval and a ping timeout of 5 s each", async () => {
  const { url } = await startServer();
  const client = createClient(url);
  // The engine opens as the client is created, and its handshake arrives
  // later, with the connection's first message.
  const handshake = new Promise<{ pingInterval: number; pingTimeout: number }>(
    (resolve) => {
      client.io.engine.once('handshake', resolve);
    },
  );

  expect(await handshake).toMatchObject({
    pingInterval: 5_000,
    pingTimeout: 5_000,
  });
});

test('a client over long-polling is refused at the handshake', async () => {
  const { url } = await startServer();
  const client = createClient(url, 'polling');

  // The handshake's own answer, 400, not a connection that failed.
  await expect(connected(client)).rejects.toMatchObject({ description: 400 });
  expect(client.connected).toBe(false);
});

test('a server listening on localhost takes a WebSocket client on every address localhost resolves to', async () => {
  const { app, market } = await startServer(undefined, 'localhost');
  const listening = app.server.address();
  if (listening === null || typeof listening === 'string') {
    throw new Error('The server listens on no port');
  }
  const port = String(listening.port);

  // `::1` and `127.0.0.1` where both exist, the one there is elsewhere.
  for (const { address, family } of await lookup('localhost', { all: true })) {
    const host = family === 6 ? `[${address}]` : address;
    const client = await connect(`http://${host}:${port}`);

    expect(await subscribed(client, ['MID'])).toStrictEqual([
      latestTick(market, 'MID'),
    ]);
  }
});
