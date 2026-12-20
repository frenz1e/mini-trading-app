import { useEffect } from 'react';
import type { Asset } from 'shared';
import { useStore } from 'zustand';

import { livePrices } from '../live-prices';
import type { PricePoint } from '../types';

/**
 * The asset's current price: the later, by time, of the price the asset came
 * with over HTTP and the latest tick of its ticker. Holds the ticker while the
 * component is mounted, and re-renders it only when that ticker's price in
 * the store changes.
 */
export function useCurrentPrice(asset: Asset): PricePoint {
  const { symbol, price, asOf } = asset;

  useEffect(() => livePrices.hold(symbol), [symbol]);

  const tick = useStore(livePrices.store, (state) => state.prices.get(symbol));

  // A tick no later than the HTTP price is ignored: docs/ARCHITECTURE.md,
  // "The current price".
  return tick !== undefined && tick.time > asOf ? tick : { price, time: asOf };
}
