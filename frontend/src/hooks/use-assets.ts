import { useQuery } from '@tanstack/react-query';
import { assetListResponseSchema } from 'shared';

import { requestApi } from '@/lib/api-client';

// Every asset of the market with its price, in the answer's order: the
// backend sends them by ticker, and the frontend does not sort. The asset
// list shows them and an asset's page reads its asset from them, so the two
// screens share this one query, its cache, retries and refetches:
// docs/stages/08.1-asset-page.md, "The asset comes from the list's answer".
// TanStack Query's defaults stay, its retries and its refetch on the
// window's focus: docs/stages/07-asset-list.md, "TanStack Query's defaults".
export function useAssets() {
  return useQuery({
    queryKey: ['assets'],
    queryFn: ({ signal }) =>
      requestApi('/api/assets', assetListResponseSchema, signal),
    select: (response) => response.assets,
    // Never collected: the answer stays for the page's lifetime. Back to the
    // list must find it in the cache however long another page was open, or
    // the list shows placeholders and the scroll restoration finds a short
    // page. An asset's page reads this query too, so this matters after a
    // page that does not, such as "Page not found". The answer is about
    // 100 KB at 1,000 assets.
    gcTime: Infinity,
  });
}
