import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { savedFavorites, saveFavoritesInAnotherTab } from '@/test/favorites';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

// Loads the store afresh, as a page load does: it reads localStorage as its
// module loads. Renders its tickers, and gives those of the first render
// too, with the fresh store's toggle.
async function loadFavorites() {
  vi.resetModules();
  const { useFavoriteStore, toggleFavorite } = await import('./store');
  const renders: (readonly string[])[] = [];
  const { result, unmount } = renderHook(() => {
    const symbols = useFavoriteStore((state) => state.symbols);
    renders.push(symbols);
    return symbols;
  });
  return { result, unmount, toggleFavorite, firstRender: renders[0] };
}

test('the favourites are saved under `favorites`, and a store loaded afresh has its tickers, in the order they were starred, on its first render', async () => {
  const before = await loadFavorites();
  act(() => {
    for (const symbol of ['MSFT', 'AAPL', 'NVDA', 'AAPL', 'AAPL']) {
      before.toggleFavorite(symbol);
    }
  });
  // AAPL, unstarred and starred again, is the newest.
  const starred = ['MSFT', 'NVDA', 'AAPL'];
  expect(before.result.current).toStrictEqual(starred);
  expect(localStorage.getItem('favorites')).toBe(savedFavorites(starred));
  before.unmount();

  const { firstRender } = await loadFavorites();
  expect(firstRender).toStrictEqual(starred);
});

test.each<{ saved: string; value: string; expected: string[] }>([
  { saved: 'text that is not JSON', value: '{', expected: [] },
  { saved: 'null', value: 'null', expected: [] },
  { saved: 'a number', value: '5', expected: [] },
  { saved: 'a string', value: '"AAPL"', expected: [] },
  {
    saved: 'a state that is a string',
    value: JSON.stringify({ state: 'AAPL', version: 0 }),
    expected: [],
  },
  {
    saved: 'a state without tickers',
    value: JSON.stringify({ state: {}, version: 0 }),
    expected: [],
  },
  {
    saved: 'tickers that are a string',
    value: JSON.stringify({ state: { symbols: 'AAPL' }, version: 0 }),
    expected: [],
  },
  {
    saved: 'tickers that are numbers',
    value: JSON.stringify({ state: { symbols: [1, 2] }, version: 0 }),
    expected: [],
  },
  {
    saved: 'a number among the tickers',
    value: JSON.stringify({ state: { symbols: ['AAPL', 1] }, version: 0 }),
    expected: [],
  },
  {
    saved: 'a repeated ticker',
    value: savedFavorites(['AAPL', 'MSFT', 'AAPL']),
    expected: ['AAPL', 'MSFT'],
  },
])(
  'a saved value of $saved loads as $expected, with no error',
  async ({ value, expected }) => {
    localStorage.setItem('favorites', value);
    const consoleError = vi.spyOn(console, 'error');

    const { firstRender } = await loadFavorites();

    expect(firstRender).toStrictEqual(expected);
    expect(consoleError).not.toHaveBeenCalled();
  },
);

test("another tab's change of the favourites shows here at once, and a change here then keeps it: new tickers, their removal, a clear of the whole storage", async () => {
  const { result, toggleFavorite } = await loadFavorites();
  expect(result.current).toStrictEqual([]);

  saveFavoritesInAnotherTab(['MSFT', 'AAPL']);
  expect(result.current).toStrictEqual(['MSFT', 'AAPL']);

  // This tab saves its whole list, the other tab's tickers in it.
  act(() => {
    toggleFavorite('NVDA');
  });
  expect(localStorage.getItem('favorites')).toBe(
    savedFavorites(['MSFT', 'AAPL', 'NVDA']),
  );

  // Another tab removes them.
  act(() => {
    localStorage.removeItem('favorites');
    window.dispatchEvent(new StorageEvent('storage', { key: 'favorites' }));
  });
  expect(result.current).toStrictEqual([]);

  // Another tab clears the whole storage: the event has no key.
  saveFavoritesInAnotherTab(['NVDA']);
  expect(result.current).toStrictEqual(['NVDA']);
  act(() => {
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
  });
  expect(result.current).toStrictEqual([]);
});
