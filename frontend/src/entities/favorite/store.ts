import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { savedSymbols } from './utils';

// The localStorage key the favourites are saved under.
const storageKey = 'favorites';

interface FavoriteState {
  // The starred tickers in the order they were starred, the newest last.
  symbols: readonly string[];
}

// Zustand's persist saves the tickers in localStorage on every change and
// loads them as this module loads. localStorage answers synchronously, so
// the favourites are in place on the first render. With localStorage
// blocked, reading it throws: persist then keeps the favourites in memory
// until the page closes and warns on every change. A write that fails for
// lack of space is the one failure it passes on, out of reach at tens of
// bytes. docs/stages/09-watchlist.md, "Zustand `persist`, with a check of
// the saved value".
export const useFavoriteStore = create<FavoriteState>()(
  persist((): FavoriteState => ({ symbols: [] }), {
    name: storageKey,
    // Every load replaces the tickers with the saved ones, so a load that
    // finds nothing saved, after another tab removed them, leaves none.
    merge: (saved) => ({ symbols: savedSymbols(saved) }),
  }),
);

// Stars the ticker, as the newest, or removes its star if it has one.
export function toggleFavorite(symbol: string) {
  useFavoriteStore.setState((state) => ({
    symbols: state.symbols.includes(symbol)
      ? state.symbols.filter((starred) => starred !== symbol)
      : [...state.symbols, symbol],
  }));
}

// Each tab writes its whole list, so two tabs would overwrite each other's
// changes: on another tab's change of the favourites, or a clear of the
// whole storage, which has no key, the store loads them again. A load sets
// the state without saving it back. Only the key is read: the event's
// storage is not compared with localStorage, whose getter throws where it is
// blocked. Such a page has no storage to be told about, so the event never
// reaches it, and persist gives it no `persist` API.
// docs/stages/09-watchlist.md, "Tabs in sync".
window.addEventListener('storage', (event) => {
  if (event.key === storageKey || event.key === null) {
    void useFavoriteStore.persist.rehydrate();
  }
});
