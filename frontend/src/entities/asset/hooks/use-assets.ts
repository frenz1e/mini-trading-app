import { useQuery } from '@tanstack/react-query';

import { fetchAssets } from '../api/fetch-assets';

// Every asset of the market with its price, in the answer's order: the
// backend sends them by ticker, and the frontend does not sort. The asset
// list shows them, an asset's page reads its asset from them, and the
// watchlist in the header finds its tickers among them, so all three
// share this one query, its cache, retries and refetches:
// docs/stages/08.1-asset-page.md, "The asset comes from the list's answer".
// TanStack Query's defaults stay, its retries and its refetch on the
// window's focus: docs/stages/07-asset-list.md, "TanStack Query's defaults".
export function useAssets() {
  return useQuery({
    queryKey: ['assets'],
    queryFn: fetchAssets,
    select: (response) => response.assets,
    // Never collected: the answer stays for the page's lifetime. Back to the
    // list must find it in the cache however long another page was open, or
    // the list shows placeholders and the scroll restoration finds a short
    // page. The watchlist keeps the query observed on every screen today;
    // this rule does not rely on it. The answer is about 100 KB at 1,000
    // assets.
    gcTime: Infinity,
  });
}
