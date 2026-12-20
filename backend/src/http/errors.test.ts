import { apiErrorResponseSchema, assetListResponseSchema } from 'shared';
import { expect, onTestFinished, test } from 'vitest';

import { buildApp } from '@/app';
import { createTestMarket } from '@/market/test-helpers';
import type { MarketDataSource } from '@/market/types';
import { captureLogs } from '@/test-helpers';

test.each([
  {
    request: 'an unknown address under /api',
    method: 'GET',
    url: '/api/unknown',
    status: 404,
    code: 'NOT_FOUND',
  },
  {
    request: 'a method with no route',
    method: 'DELETE',
    url: '/api/assets/MID',
    status: 404,
    code: 'NOT_FOUND',
  },
  // Fastify's own 4xx, which it answers with a body of its own unless told
  // otherwise.
  {
    request: 'a malformed address',
    method: 'GET',
    url: '/api/assets/%E0',
    status: 400,
    code: 'INVALID_REQUEST',
  },
  {
    request: "a ticker longer than Fastify's limit on a parameter",
    method: 'GET',
    url: `/api/assets/${'A'.repeat(101)}`,
    status: 400,
    code: 'INVALID_REQUEST',
  },
  // Fastify reads the body before it finds that no route takes it.
  {
    request: 'a body Fastify cannot parse',
    method: 'POST',
    url: '/api/assets',
    headers: { 'content-type': 'application/json' },
    payload: '{',
    status: 400,
    code: 'INVALID_REQUEST',
  },
  // A body of a media type Fastify has no parser for is left unread there,
  // so the address with no route decides.
  {
    request: 'a media type Fastify does not take, at an address with no route,',
    method: 'POST',
    url: '/api/assets',
    headers: { 'content-type': 'text/xml' },
    payload: '<asset/>',
    status: 404,
    code: 'NOT_FOUND',
  },
])(
  '$request answers $status $code',
  async ({ method, url, headers, payload, status, code }) => {
    const app = buildApp(createTestMarket());
    onTestFinished(() => app.close());

    const response = await app.inject({ method, url, headers, payload });

    expect(response.statusCode).toBe(status);
    const body: unknown = response.json();
    expect(apiErrorResponseSchema.parse(body).error.code).toBe(code);
  },
);

const FAILURE = 'The market data source failed';

function fail(): never {
  throw new Error(FAILURE);
}

// A market data source whose every read throws.
const failingSource: MarketDataSource = {
  getAssets: fail,
  getAsset: fail,
  getHistory: fail,
  addTickListener: () => () => undefined,
};

test.each([
  '/api/assets',
  '/api/assets/MID',
  '/api/assets/MID/history?period=1D',
])(
  'a source that throws makes %s answer 500 INTERNAL_ERROR, with the error in the log and not in the answer',
  async (url) => {
    const logs = captureLogs();
    const app = buildApp(failingSource, { logger: logs.logger });
    onTestFinished(() => app.close());

    const response = await app.inject({ method: 'GET', url });

    expect(response.statusCode).toBe(500);
    const body: unknown = response.json();
    expect(apiErrorResponseSchema.parse(body).error.code).toBe(
      'INTERNAL_ERROR',
    );
    expect(response.body).not.toContain(FAILURE);
    expect(
      logs.entries
        .filter((entry) => entry.level >= 50)
        .map((entry) => entry.err?.message),
    ).toStrictEqual([FAILURE]);
  },
);

test("a request that arrives while the app closes is answered by its route, not by Fastify's 503", async () => {
  const market = createTestMarket();
  const app = buildApp(market);
  onTestFinished(() => app.close());
  let answer: { status: number; body: unknown } | undefined;
  // Hooks run in the order they are added, so this one runs after the app's
  // own: the app is closing, and its server still listens.
  app.addHook('preClose', async () => {
    const response = await fetch(`${app.listeningOrigin}/api/assets`);
    answer = { status: response.status, body: await response.json() };
  });
  await app.listen({ port: 0, host: '127.0.0.1' });

  await app.close();

  expect(answer?.status).toBe(200);
  expect(assetListResponseSchema.parse(answer?.body)).toStrictEqual({
    assets: market.getAssets(),
  });
});
