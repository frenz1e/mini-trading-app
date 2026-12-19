import * as z from 'zod';

import { priceSchema, stockSymbolSchema, timestampSchema } from './values';

// A stock with its current price, the price as of `asOf`. Also the body of
// `GET /api/stocks/:symbol`.
export const stockSchema = z.object({
  symbol: stockSymbolSchema,
  name: z.string().min(1),
  // The form of an ISO 4217 code, which `Intl.NumberFormat` takes.
  currency: z.string().regex(/^[A-Z]{3}$/),
  price: priceSchema,
  asOf: timestampSchema,
});

export type Stock = z.infer<typeof stockSchema>;

// The body of `GET /api/stocks`.
export const stockListResponseSchema = z.object({
  stocks: z.array(stockSchema),
});

export type StockListResponse = z.infer<typeof stockListResponseSchema>;
