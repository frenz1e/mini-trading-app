import { useFavoriteStore } from '../store';

/** The starred tickers in the order they were starred, the newest last. */
export function useFavoriteSymbols(): readonly string[] {
  return useFavoriteStore((state) => state.symbols);
}
