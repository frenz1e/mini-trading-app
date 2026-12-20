import type { FastifyPluginCallback } from 'fastify';
import { healthResponseSchema, type HealthResponse } from 'shared';

import { toFastifySchema } from './utils';

export const healthRoutes: FastifyPluginCallback = (app, _options, done) => {
  app.get<{ Reply: HealthResponse }>(
    '/health',
    { schema: { response: { 200: toFastifySchema(healthResponseSchema) } } },
    () => ({ status: 'ok' }),
  );
  done();
};
