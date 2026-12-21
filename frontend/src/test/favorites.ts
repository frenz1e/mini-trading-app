// The favourites as localStorage holds them, imported by tests only.
import { act } from '@testing-library/react';

// The starred tickers as Zustand's persist saves them under `favorites`.
export function savedFavorites(symbols: string[]): string {
  return JSON.stringify({ state: { symbols }, version: 0 });
}

// Another tab's change of the favourites: that tab saves them, and the
// browser tells this one with a storage event, on which the app's store
// loads them. jsdom has one tab, so the event is fired here by hand.
export function saveFavoritesInAnotherTab(symbols: string[]) {
  localStorage.setItem('favorites', savedFavorites(symbols));
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'favorites' }));
  });
}
