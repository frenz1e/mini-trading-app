import Fastify, { type FastifyServerOptions } from 'fastify';

import { healthRoutes } from '@/http/health';

// Builds the app without starting it: the server listens on it, and tests
// send it requests with `app.inject()`.
export function buildApp(options?: FastifyServerOptions) {
  const app = Fastify(options);
  // Plugins load on `listen()`, `ready()` or `inject()`, which also report
  // their errors.
  app.register(healthRoutes, { prefix: '/api' });
  return app;
}
