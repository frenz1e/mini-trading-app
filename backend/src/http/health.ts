import type { FastifyPluginCallback } from 'fastify';
import { healthResponseSchema, type HealthResponse } from 'shared';
import * as z from 'zod';

export const healthRoutes: FastifyPluginCallback = (app, _options, done) => {
  app.get<{ Reply: HealthResponse }>(
    '/health',
    {
      schema: {
        // Fastify serializes the reply with fast-json-stringify, which takes
        // JSON Schema draft 7; Zod emits draft 2020-12 unless told otherwise.
        response: {
          200: z.toJSONSchema(healthResponseSchema, { target: 'draft-07' }),
        },
      },
    },
    () => ({ status: 'ok' }),
  );
  done();
};
