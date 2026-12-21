import { priceHistoryResponseSchema, type Period } from 'shared';

import { requestApi } from '@/shared/api/http-client';

export function fetchPriceHistory(
  symbol: string,
  period: Period,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({ period });
  return requestApi(
    `/api/assets/${encodeURIComponent(symbol)}/history?${query.toString()}`,
    priceHistoryResponseSchema,
    signal,
  );
}
