import type { Asset } from 'shared';

import { useAssets } from '@/entities/asset';
import { useFavoriteSymbols } from '@/entities/favorite';

// The starred assets, in the order their tickers were starred. A ticker
// the answer does not hold is skipped, and stays saved. None until the
// list's answer comes, and none after it fails without one: the list's own
// query, shared with both pages, whose loading and errors are the page's to
// show, with its "Try again".
export function useWatchlistAssets(): Asset[] {
  const { data: assets } = useAssets();
  const symbols = useFavoriteSymbols();
  const assetsBySymbol = new Map(
    assets?.map((asset): [string, Asset] => [asset.symbol, asset]),
  );
  return symbols.flatMap((symbol) => assetsBySymbol.get(symbol) ?? []);
}
