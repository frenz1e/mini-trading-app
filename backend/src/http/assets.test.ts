import {
  apiErrorResponseSchema,
  assetListResponseSchema,
  assetSchema,
  periodSchema,
  priceHistoryResponseSchema,
} from 'shared';
import { describe, expect, onTestFinished, test } from 'vitest';

import { buildApp } from '@/app';
import {
  MINUTE,
  START,
  assetOf,
  createTestMarket,
  expectValidHistory,
  historyOf,
  runMarket,
} from '@/market/test-helpers';
import { APP_TEST_ASSETS } from '@/test-helpers';

// The app on a market of its own, at START until the test advances it.
function startApp() {
  const market = createTestMarket(APP_TEST_ASSETS);
  const app = buildApp(market);
  onTestFinished(() => app.close());
  return { app, market };
}

test("GET /api/assets answers 200 with every asset of the market at its current price, in the market's order, before and after the market advances", async () => {
  const { app, market } = startApp();
  const assetList = async () => {
    const response = await app.inject({ method: 'GET', url: '/api/assets' });
    expect(response.statusCode).toBe(200);
    const body: unknown = response.json();
    return assetListResponseSchema.parse(body);
  };

  const before = market.getAssets();
  expect(await assetList()).toStrictEqual({ assets: before });
  runMarket(market, START, START + 1000);
  // Every asset has ticked since.
  expect(market.getAssets()).not.toStrictEqual(before);
  expect(await assetList()).toStrictEqual({ assets: market.getAssets() });
});

describe('GET /api/assets/:symbol', () => {
  test('a ticker of the market, BRK.B, answers 200 with the asset at its current price, before and after the market advances', async () => {
    const { app, market } = startApp();
    const asset = async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/assets/BRK.B',
      });
      expect(response.statusCode).toBe(200);
      const body: unknown = response.json();
      return assetSchema.parse(body);
    };

    const before = assetOf(market, 'BRK.B');
    expect(await asset()).toStrictEqual(before);
    runMarket(market, START, START + 1000);
    // The asset has ticked since.
    expect(assetOf(market, 'BRK.B')).not.toStrictEqual(before);
    expect(await asset()).toStrictEqual(assetOf(market, 'BRK.B'));
  });

  test.each([
    {
      ticker: 'a ticker in another case, brk.b',
      url: '/api/assets/brk.b',
      status: 404,
      code: 'ASSET_NOT_FOUND',
      mentions: 'brk.b',
    },
    {
      ticker: 'an unknown ticker',
      url: '/api/assets/XYZ',
      status: 404,
      code: 'ASSET_NOT_FOUND',
      mentions: 'XYZ',
    },
    {
      ticker: 'an empty ticker',
      url: '/api/assets/',
      status: 400,
      code: 'INVALID_REQUEST',
      mentions: 'symbol',
    },
  ])(
    '$ticker answers $status $code',
    async ({ url, status, code, mentions }) => {
      const { app } = startApp();

      const response = await app.inject({ method: 'GET', url });

      expect(response.statusCode).toBe(status);
      const body: unknown = response.json();
      const { error } = apiErrorResponseSchema.parse(body);
      expect(error.code).toBe(code);
      expect(error.message).toContain(mentions);
    },
  );
});

describe('GET /api/assets/:symbol/history', () => {
  test.each(periodSchema.options)(
    "the period %s answers 200 with the asset's candles, ending at its current price, before and after the market advances",
    async (period) => {
      const { app, market } = startApp();
      const check = async () => {
        const response = await app.inject({
          method: 'GET',
          url: `/api/assets/MID/history?period=${period}`,
        });

        expect(response.statusCode).toBe(200);
        const body: unknown = response.json();
        const history = priceHistoryResponseSchema.parse(body);
        const asset = assetOf(market, 'MID');
        // The interval and the number of candles of Stage 4's table.
        expectValidHistory(history, period);
        expect(history).toStrictEqual(historyOf(market, 'MID', period));
        expect(history.asOf).toBe(asset.asOf);
        expect(history.candles.at(-1)?.close).toBe(asset.price);
      };

      await check();
      // Across midnight, a candle boundary of every period.
      runMarket(market, START, START + 10 * MINUTE);
      await check();
    },
  );

  test.each([
    {
      problem: 'an unknown ticker',
      query: 'XYZ/history?period=1D',
      status: 404,
      code: 'ASSET_NOT_FOUND',
      mentions: 'XYZ',
    },
    {
      problem: 'a missing period',
      query: 'MID/history',
      status: 400,
      code: 'INVALID_REQUEST',
      mentions: 'period',
    },
    {
      problem: 'the period 5Y',
      query: 'MID/history?period=5Y',
      status: 400,
      code: 'INVALID_REQUEST',
      mentions: 'period',
    },
    {
      problem: 'the period 1d',
      query: 'MID/history?period=1d',
      status: 400,
      code: 'INVALID_REQUEST',
      mentions: 'period',
    },
    {
      problem: 'a period given twice',
      query: 'MID/history?period=1D&period=1W',
      status: 400,
      code: 'INVALID_REQUEST',
      mentions: 'period',
    },
    {
      // The request is checked before the asset is looked up.
      problem: 'an unknown ticker with the period 5Y',
      query: 'XYZ/history?period=5Y',
      status: 400,
      code: 'INVALID_REQUEST',
      mentions: 'period',
    },
  ])(
    '$problem answers $status $code',
    async ({ query, status, code, mentions }) => {
      const { app } = startApp();

      const response = await app.inject({
        method: 'GET',
        url: `/api/assets/${query}`,
      });

      expect(response.statusCode).toBe(status);
      const body: unknown = response.json();
      const { error } = apiErrorResponseSchema.parse(body);
      expect(error.code).toBe(code);
      expect(error.message).toContain(mentions);
    },
  );

  test('a query parameter the address does not take is dropped, not rejected', async () => {
    const { app, market } = startApp();

    const response = await app.inject({
      method: 'GET',
      url: '/api/assets/MID/history?period=1D&x=1',
    });

    expect(response.statusCode).toBe(200);
    const body: unknown = response.json();
    expect(priceHistoryResponseSchema.parse(body)).toStrictEqual(
      historyOf(market, 'MID', '1D'),
    );
  });
});
