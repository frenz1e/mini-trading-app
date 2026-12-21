// A spy on the tickers the live prices hold, imported by tests only.
import { vi } from 'vitest';

import { livePrices } from '@/entities/live-price';

// Counts the holders of each ticker in place of the live prices' hold, and
// gives a function that returns the tickers held now, sorted. Restored by
// `vi.restoreAllMocks`.
export function spyOnHolds() {
  const holds = new Map<string, number>();
  vi.spyOn(livePrices, 'hold').mockImplementation((symbol) => {
    holds.set(symbol, (holds.get(symbol) ?? 0) + 1);
    let released = false;
    return () => {
      if (!released) {
        released = true;
        holds.set(symbol, (holds.get(symbol) ?? 0) - 1);
      }
    };
  });
  return () =>
    [...holds]
      .filter(([, holders]) => holders > 0)
      .map(([symbol]) => symbol)
      .sort();
}
