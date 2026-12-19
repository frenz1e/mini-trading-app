import { expect, test } from 'vitest';
import * as z from 'zod';

import { apiErrorResponseSchema } from './errors';
import { historyQuerySchema, priceHistoryResponseSchema } from './history';
import { stockListResponseSchema, stockSchema } from './stocks';

// The schemas the backend hands to Fastify, converted the way it does.
test.each([
  { name: 'the stock list', schema: stockListResponseSchema },
  { name: 'one stock', schema: stockSchema },
  { name: 'the price history', schema: priceHistoryResponseSchema },
  { name: 'the history query', schema: historyQuerySchema },
  { name: 'the error body', schema: apiErrorResponseSchema },
])('$name converts to draft-07 JSON Schema', ({ schema }) => {
  expect(z.toJSONSchema(schema, { target: 'draft-07' })).toMatchObject({
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
  });
});
