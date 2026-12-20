import { createStore } from 'zustand/vanilla';

import type { LatestTick, LivePricesState } from './types';

export function createLivePricesStore() {
  return createStore<LivePricesState>()(() => ({
    status: 'connecting',
    prices: new Map<string, LatestTick>(),
  }));
}
