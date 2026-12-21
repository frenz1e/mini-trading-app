import { useFavoriteStore } from '../store';

/**
 * Whether the ticker is starred. Re-renders the component only when this
 * ticker gets its star or loses it, not on every change of the favourites.
 */
export function useIsFavorite(symbol: string): boolean {
  return useFavoriteStore((state) => state.symbols.includes(symbol));
}
