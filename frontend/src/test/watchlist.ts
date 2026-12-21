// The watchlist as localStorage holds it, imported by tests only.
import { act } from '@testing-library/react';

// The watchlist's tickers as Zustand's persist saves them under
// `watchlist`.
export function savedWatchlist(symbols: string[]): string {
  return JSON.stringify({ state: { symbols }, version: 0 });
}

// Another tab's change of the watchlist: that tab saves it, and the browser
// tells this one with a storage event, on which the app's store loads it.
// jsdom has one tab, so the event is fired here by hand.
export function saveWatchlistInAnotherTab(symbols: string[]) {
  localStorage.setItem('watchlist', savedWatchlist(symbols));
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'watchlist' }));
  });
}
