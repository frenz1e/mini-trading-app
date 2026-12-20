import * as z from 'zod';

import { priceSchema, symbolSchema, timestampSchema } from './values';

// A period of the price history, shortest first.
export const periodSchema = z.enum(['1D', '1W', '1M', '3M', '1Y']);

export type Period = z.infer<typeof periodSchema>;

// The query of `GET /api/assets/:symbol/history`.
export const historyQuerySchema = z.object({
  period: periodSchema,
});

export type HistoryQuery = z.infer<typeof historyQuerySchema>;

// The address parameters of `GET /api/assets/:symbol` and of its history.
export const assetParamsSchema = z.object({
  symbol: symbolSchema,
});

export type AssetParams = z.infer<typeof assetParamsSchema>;

// One interval of the price history, starting at `time`.
const candleSchema = z.object({
  time: timestampSchema,
  open: priceSchema,
  high: priceSchema,
  low: priceSchema,
  close: priceSchema,
});

export type Candle = z.infer<typeof candleSchema>;

// The body of `GET /api/assets/:symbol/history`. Its rules:
// docs/ARCHITECTURE.md, "Candles".
export const priceHistoryResponseSchema = z.object({
  // Milliseconds.
  interval: z.int().positive(),
  asOf: timestampSchema,
  candles: z.array(candleSchema).min(1),
});

export type PriceHistoryResponse = z.infer<typeof priceHistoryResponseSchema>;
