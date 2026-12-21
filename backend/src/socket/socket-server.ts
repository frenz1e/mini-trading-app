import type { FastifyInstance } from 'fastify';
import {
  subscriptionSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from 'shared';
import { Server } from 'socket.io';

import type { MarketDataSource } from '@/market/types';

// Serves the live ticks over Socket.IO on the app's own HTTP server. A
// connection's subscriptions are rooms, one per asset, named by its ticker:
// one listener on the market sends each tick to its room, so a tick is
// encoded once for all its subscribers.
export function attachSocketServer(
  app: FastifyInstance,
  market: MarketDataSource,
): void {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(
    app.server,
    {
      // Socket.IO serves `/api/socket/`, with the trailing slash it adds;
      // `/api/socket` itself goes on to Fastify.
      path: '/api/socket',
      // WebSocket only. With BACKEND_HOST=localhost Fastify listens on every
      // address localhost resolves to, through one more server for each
      // address after the first, and those servers pass only WebSocket
      // upgrades on to this one: a long poll sent to them would reach
      // Fastify's routes and answer 404.
      transports: ['websocket'],
      // The frontend bundles the client itself.
      serveClient: false,
      // A ping every 5 s, and 5 s for its pong: a client sees a silent loss
      // within 10 s. Why: docs/ARCHITECTURE.md, "HTTP and the socket between
      // the frontend and the backend".
      pingInterval: 5_000,
      pingTimeout: 5_000,
    },
  );

  // One listener for the whole server: each tick is encoded once and sent to
  // its asset's room, so an asset nobody follows costs the encoding of its
  // ticks and the lookup of its room.
  const removeTickListener = market.addTickListener((tick) => {
    io.to(tick.symbol).emit('tick', tick);
  });

  io.on('connection', (socket) => {
    // A message that fails its schema is ignored as a whole and logged. The
    // connection stays, and the client is told nothing. The log holds the
    // number of issues and the first one only: a message of 1 MB can hold
    // half a million wrong tickers.
    const parse = (event: keyof ClientToServerEvents, message: unknown) => {
      const result = subscriptionSchema.safeParse(message);
      if (!result.success) {
        const { issues } = result.error;
        app.log.info(
          {
            socketId: socket.id,
            event,
            issueCount: issues.length,
            firstIssue: issues[0],
          },
          'Ignored a socket message that fails its schema',
        );
      }
      return result.data;
    };

    socket.on('subscribe', (message: unknown) => {
      const subscription = parse('subscribe', message);
      if (subscription === undefined) {
        return;
      }
      for (const symbol of subscription.symbols) {
        // Already subscribed, by this message or an earlier one.
        if (socket.rooms.has(symbol)) {
          continue;
        }
        // Only a known ticker becomes a room.
        const asset = market.getAsset(symbol);
        if (asset === undefined) {
          continue;
        }
        // The in-memory adapter joins at once and returns nothing. The market
        // advances only in its timer's callback, so no tick of the asset can
        // come between the join and its latest tick, sent here.
        void socket.join(symbol);
        socket.emit('tick', { symbol, price: asset.price, time: asset.asOf });
      }
    });

    socket.on('unsubscribe', (message: unknown) => {
      const subscription = parse('unsubscribe', message);
      if (subscription === undefined) {
        return;
      }
      for (const symbol of subscription.symbols) {
        // Every socket is also in a room named by its own id, which a ticker
        // must not take it out of. Leaving a room it is not in does nothing.
        if (symbol !== socket.id) {
          void socket.leave(symbol);
        }
      }
    });
  });

  // Fastify closes its HTTP server after this hook and waits for every
  // connection: an open WebSocket would keep it from closing. The engine's
  // `close()` closes every Socket.IO connection and nothing else; Socket.IO's
  // own would also close the HTTP server and wait for it, which is Fastify's
  // to do.
  app.addHook('preClose', () => {
    removeTickListener();
    io.engine.close();
  });
}
