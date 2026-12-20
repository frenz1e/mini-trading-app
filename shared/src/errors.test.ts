import { expect, test } from 'vitest';

import { apiErrorResponseSchema } from './errors';

const message = 'A message for developers';

test.each([
  'ASSET_NOT_FOUND',
  'NOT_FOUND',
  'INVALID_REQUEST',
  'INTERNAL_ERROR',
])('the error body passes with the code %s', (code) => {
  const body = { error: { code, message } };

  expect(apiErrorResponseSchema.parse(body)).toStrictEqual(body);
});

test('the error body fails with an unknown code', () => {
  const body = { error: { code: 'BAD_GATEWAY', message } };

  expect(apiErrorResponseSchema.safeParse(body).error?.issues).toMatchObject([
    { path: ['error', 'code'] },
  ]);
});

test('an unknown field in the error body is dropped, not rejected', () => {
  const body = { error: { code: 'ASSET_NOT_FOUND', message } };
  const extended = { error: { ...body.error, details: [] }, statusCode: 404 };

  expect(apiErrorResponseSchema.parse(extended)).toStrictEqual(body);
});
