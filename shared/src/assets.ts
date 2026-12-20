import * as z from 'zod';

import { priceSchema, symbolSchema, timestampSchema } from './values';

// An asset with its current price, the price as of `asOf`. Also the body of
// `GET /api/assets/:symbol`.
export const assetSchema = z.object({
  symbol: symbolSchema,
  name: z.string().min(1),
  // The form of an ISO 4217 code, which `Intl.NumberFormat` takes.
  currency: z.string().regex(/^[A-Z]{3}$/),
  price: priceSchema,
  asOf: timestampSchema,
});

export type Asset = z.infer<typeof assetSchema>;

// The body of `GET /api/assets`.
export const assetListResponseSchema = z.object({
  assets: z.array(assetSchema),
});

export type AssetListResponse = z.infer<typeof assetListResponseSchema>;
