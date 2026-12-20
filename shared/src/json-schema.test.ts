import { expect, test } from 'vitest';
import * as z from 'zod';

import { assetListResponseSchema, assetSchema } from './assets';
import { apiErrorResponseSchema } from './errors';
import {
  assetParamsSchema,
  historyQuerySchema,
  priceHistoryResponseSchema,
} from './history';

// The schemas the backend hands to Fastify, converted the way it does.
test.each([
  { name: 'the asset list', schema: assetListResponseSchema },
  { name: 'one asset', schema: assetSchema },
  { name: 'the price history', schema: priceHistoryResponseSchema },
  { name: 'the history query', schema: historyQuerySchema },
  { name: "the asset's address parameters", schema: assetParamsSchema },
  { name: 'the error body', schema: apiErrorResponseSchema },
])('$name converts to draft-07 JSON Schema', ({ schema }) => {
  expect(z.toJSONSchema(schema, { target: 'draft-07' })).toMatchObject({
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
  });
});
