import { useEffect } from 'react';
import type { Asset } from 'shared';
import { useStore } from 'zustand';

import { livePrices } from '../live-prices';
import type { CurrentPrice } from '../types';
import { pickCurrentPrice } from '../utils';

/**
 * The asset's current price and its time, the later of the price the asset
 * came with over HTTP and the latest tick of its ticker, and its previous
 * price: `pickCurrentPrice`. Holds the ticker while the component is
 * mounted, and re-renders it only when that ticker's entry in the store
 * changes.
 */
export function useCurrentPrice(asset: Asset): CurrentPrice {
  const { symbol } = asset;

  useEffect(() => livePrices.hold(symbol), [symbol]);

  const tick = useStore(livePrices.store, (state) => state.prices.get(symbol));

  return pickCurrentPrice(asset, tick);
}
