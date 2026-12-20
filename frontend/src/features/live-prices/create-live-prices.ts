import { tickSchema } from 'shared';
import { createStore } from 'zustand/vanilla';

import type {
  LatestTick,
  LivePrices,
  LivePricesSocket,
  LivePricesState,
  PricePoint,
} from './types';

/**
 * The live prices over one socket: the connection's status, the latest price
 * of each ticker, and the subscriptions the screens hold. The scope and the
 * decisions: docs/stages/06-live-prices.md.
 */
export function createLivePrices(socket: LivePricesSocket): LivePrices {
  const store = createStore<LivePricesState>()(() => ({
    status: 'connecting',
    prices: new Map<string, LatestTick>(),
  }));

  // Wanted: the tickers that have a holder, one holder per hold.
  const holders = new Map<string, Set<object>>();
  // Sent: the tickers this connection is subscribed to.
  const sent = new Set<string>();
  let syncQueued = false;

  // The latest tick of each ticker that has not reached the store yet.
  const buffer = new Map<string, PricePoint>();
  let frameRequested = false;

  // Sends the difference between wanted and sent. Nothing goes out while
  // disconnected: Socket.IO would queue it and replay it after the reconnect,
  // when the connection starts with nothing subscribed.
  function sync() {
    if (!socket.connected) {
      return;
    }
    const added = [...holders.keys()].filter((symbol) => !sent.has(symbol));
    const removed = [...sent].filter((symbol) => !holders.has(symbol));
    if (added.length > 0) {
      for (const symbol of added) {
        sent.add(symbol);
      }
      socket.emit('subscribe', { symbols: added });
    }
    if (removed.length > 0) {
      for (const symbol of removed) {
        sent.delete(symbol);
      }
      socket.emit('unsubscribe', { symbols: removed });
    }
  }

  // React runs the effects of one commit in one pass, and a microtask runs
  // right after it, in a hidden tab too: the changes of one task go out
  // together.
  function queueSync() {
    if (syncQueued) {
      return;
    }
    syncQueued = true;
    queueMicrotask(() => {
      syncQueued = false;
      sync();
    });
  }

  // The buffer goes into the store as one update. A hidden tab gets no
  // frames and paints nothing; its buffer holds one tick per ticker until
  // the tab returns.
  function flush() {
    frameRequested = false;
    const prices = new Map(store.getState().prices);
    for (const [symbol, point] of buffer) {
      // Each tick is compared with the stored one, not with the ticks
      // coalesced before it within the frame: a different price makes the
      // stored point the previous, the same price keeps its previous.
      const stored = prices.get(symbol);
      let previous: PricePoint | undefined;
      if (stored !== undefined) {
        previous =
          stored.price === point.price
            ? stored.previous
            : { price: stored.price, time: stored.time };
      }
      prices.set(
        symbol,
        previous === undefined ? point : { ...point, previous },
      );
    }
    buffer.clear();
    store.setState({ prices });
  }

  socket.on('connect', () => {
    store.setState({ status: 'connected' });
    sync();
  });

  // The server forgets the subscriptions of a connection that drops. Socket.IO
  // buffers what is emitted while its ping is overdue, before it reports the
  // drop, and would replay it on the next connect: a `subscribe` of a ticker
  // released meanwhile would then stay on the server.
  socket.on('disconnect', () => {
    sent.clear();
    socket.sendBuffer = [];
    store.setState({ status: 'disconnected' });
  });

  // A failed attempt, the first one included. Socket.IO tries again.
  socket.on('connect_error', () => {
    store.setState({ status: 'disconnected' });
  });

  socket.on('tick', (message: unknown) => {
    const result = tickSchema.safeParse(message);
    if (!result.success) {
      // Dropped; the connection stays.
      console.error('Dropped a tick that fails its schema', result.error);
      return;
    }
    const { symbol, price, time } = result.data;
    // A tick that arrives twice or late changes nothing: docs/ARCHITECTURE.md,
    // "The current price".
    const latest = buffer.get(symbol) ?? store.getState().prices.get(symbol);
    if (latest !== undefined && time <= latest.time) {
      return;
    }
    buffer.set(symbol, { price, time });
    if (!frameRequested) {
      frameRequested = true;
      requestAnimationFrame(flush);
    }
  });

  return {
    store,
    connect() {
      socket.connect();
    },
    hold(symbol) {
      const holder = {};
      const symbolHolders = holders.get(symbol) ?? new Set<object>();
      symbolHolders.add(holder);
      holders.set(symbol, symbolHolders);
      queueSync();

      return () => {
        const current = holders.get(symbol);
        // Released already: the ticker's holders no longer include it.
        if (current === undefined || !current.delete(holder)) {
          return;
        }
        if (current.size === 0) {
          holders.delete(symbol);
        }
        queueSync();
      };
    },
  };
}
