import { healthResponseSchema } from 'shared';
import { expect, onTestFinished, test } from 'vitest';

import { buildApp } from '@/app';
import { createTestMarket } from '@/market/test-helpers';

test('GET /api/health answers 200 with a body that matches the shared schema', async () => {
  const app = buildApp(createTestMarket());
  onTestFinished(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/api/health' });

  expect(response.statusCode).toBe(200);
  const body: unknown = response.json();
  expect(() => healthResponseSchema.parse(body)).not.toThrow();
  expect(body).toStrictEqual({ status: 'ok' });
});
