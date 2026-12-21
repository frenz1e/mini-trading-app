import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { savedSymbols } from './utils';

// The localStorage key the watchlist is saved under.
const storageKey = 'watchlist';

interface WatchlistState {
  // The watchlist's tickers in the order they were added, the newest last.
  symbols: readonly string[];
  // Adds the ticker to the watchlist as the newest, or removes it if it is
  // there.
  toggle: (symbol: string) => void;
}

// Zustand's persist saves the tickers in localStorage on every change and
// loads them as this module loads. localStorage answers synchronously, so
// the watchlist is in place on the first render. With localStorage blocked,
// reading it throws: persist then keeps the watchlist in memory until the
// page closes and warns on every change. A write that fails for lack of
// space is the one failure it passes on, out of reach at tens of bytes.
// docs/stages/09-watchlist.md, "Zustand `persist`, with a check of the saved
// value".
export const useWatchlistStore = create<WatchlistState>()(
  persist(
    (set) => ({
      symbols: [],
      toggle: (symbol) => {
        set((state) => ({
          symbols: state.symbols.includes(symbol)
            ? state.symbols.filter((watched) => watched !== symbol)
            : [...state.symbols, symbol],
        }));
      },
    }),
    {
      name: storageKey,
      partialize: (state) => ({ symbols: state.symbols }),
      // Every load replaces the tickers with the saved ones, so a load that
      // finds nothing saved, after another tab removed them, leaves none.
      merge: (saved, current) => ({ ...current, symbols: savedSymbols(saved) }),
    },
  ),
);

// Each tab writes its whole list, so two tabs would overwrite each other's
// changes: on another tab's change of the watchlist, or a clear of the whole
// storage, which has no key, the store loads it again. A load sets the state
// without saving it back. Only the key is read: the event's storage is not
// compared with localStorage, whose getter throws where it is blocked. Such
// a page has no storage to be told about, so the event never reaches it, and
// persist gives it no `persist` API. docs/stages/09-watchlist.md, "Tabs in
// sync".
window.addEventListener('storage', (event) => {
  if (event.key === storageKey || event.key === null) {
    void useWatchlistStore.persist.rehydrate();
  }
});
