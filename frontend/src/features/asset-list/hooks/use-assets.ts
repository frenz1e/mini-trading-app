import { useQuery } from '@tanstack/react-query';
import { assetListResponseSchema } from 'shared';

import { requestApi } from '@/lib/api-client';

// Every asset of the market with its price, in the answer's order: the
// backend sends them by ticker, and the frontend does not sort. TanStack
// Query's defaults stay, its retries and its refetch on the window's focus:
// docs/stages/07-asset-list.md, "TanStack Query's defaults".
export function useAssets() {
  return useQuery({
    queryKey: ['assets'],
    queryFn: ({ signal }) =>
      requestApi('/api/assets', assetListResponseSchema, signal),
    select: (response) => response.assets,
    // Never collected. The list is the app's first screen: Back from a
    // detail must find it in the cache however long was spent there, or it
    // shows placeholders and the scroll restoration finds a short page. The
    // answer is about 100 KB at 1,000 assets.
    gcTime: Infinity,
  });
}
