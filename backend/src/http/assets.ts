import type { FastifyPluginCallback } from 'fastify';
import {
  assetListResponseSchema,
  assetParamsSchema,
  assetSchema,
  historyQuerySchema,
  priceHistoryResponseSchema,
  type Asset,
  type AssetListResponse,
  type AssetParams,
  type HistoryQuery,
  type PriceHistoryResponse,
} from 'shared';

import type { MarketDataSource } from '@/market/types';

import { ApiError } from './errors';
import { toFastifySchema } from './utils';

interface AssetRoutesOptions {
  market: MarketDataSource;
}

// The assets and their price histories, each answer the market as it stands
// at the request. Fastify checks the parameters and the query by their
// schemas before a handler runs, so an unknown ticker with a wrong period
// answers 400, and serializes the answer by its schema. The route's types
// are the inferred types of the same schemas.
export const assetRoutes: FastifyPluginCallback<AssetRoutesOptions> = (
  app,
  { market },
  done,
) => {
  app.get<{ Reply: AssetListResponse }>(
    '/assets',
    { schema: { response: { 200: toFastifySchema(assetListResponseSchema) } } },
    () => ({ assets: market.getAssets() }),
  );

  app.get<{ Params: AssetParams; Reply: Asset }>(
    '/assets/:symbol',
    {
      schema: {
        params: toFastifySchema(assetParamsSchema),
        response: { 200: toFastifySchema(assetSchema) },
      },
    },
    (request) => {
      const { symbol } = request.params;
      const asset = market.getAsset(symbol);
      if (asset === undefined) {
        throw new ApiError(
          'ASSET_NOT_FOUND',
          `No asset with the ticker ${symbol}`,
        );
      }
      return asset;
    },
  );

  app.get<{
    Params: AssetParams;
    Querystring: HistoryQuery;
    Reply: PriceHistoryResponse;
  }>(
    '/assets/:symbol/history',
    {
      schema: {
        params: toFastifySchema(assetParamsSchema),
        querystring: toFastifySchema(historyQuerySchema),
        response: { 200: toFastifySchema(priceHistoryResponseSchema) },
      },
    },
    (request) => {
      const { symbol } = request.params;
      const history = market.getHistory(symbol, request.query.period);
      if (history === undefined) {
        throw new ApiError(
          'ASSET_NOT_FOUND',
          `No asset with the ticker ${symbol}`,
        );
      }
      return history;
    },
  );

  done();
};
