import Fastify, { type FastifyServerOptions } from 'fastify';

import { assetRoutes } from '@/http/assets';
import { handleError, handleNotFound } from '@/http/errors';
import { healthRoutes } from '@/http/health';
import type { MarketDataSource } from '@/market/types';
import { attachSocketServer } from '@/socket/socket-server';

// Builds the app on a market without starting it: the server listens on it,
// and tests send it requests with `app.inject()` or listen on a free port to
// connect to its socket. The market's timer is its builder's to run.
export function buildApp(
  market: MarketDataSource,
  options?: FastifyServerOptions,
) {
  const app = Fastify({
    ...options,
    // A request that arrives while the app closes is answered by its route,
    // not by Fastify's own 503, whose body is not the error body.
    return503OnClosing: false,
    // Without it, Fastify answers a malformed address and a parameter longer
    // than its limit by itself, with a body of its own.
    frameworkErrors: handleError,
  });
  // The backend serves nothing but /api, so both handlers are the whole
  // server's.
  app.setErrorHandler(handleError);
  app.setNotFoundHandler(handleNotFound);
  // Plugins load on `listen()`, `ready()` or `inject()`, which also report
  // their errors.
  app.register(healthRoutes, { prefix: '/api' });
  app.register(assetRoutes, { prefix: '/api', market });
  attachSocketServer(app, market);
  return app;
}
