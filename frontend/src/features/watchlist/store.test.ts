import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { saveWatchlistInAnotherTab, savedWatchlist } from '@/test/watchlist';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

// Loads the store afresh, as a page load does: it reads localStorage as its
// module loads. Renders its selectors, and gives the tickers of their first
// render too.
async function loadWatchlist() {
  vi.resetModules();
  const { useWatchlistStore } = await import('./store');
  const renders: (readonly string[])[] = [];
  const { result, unmount } = renderHook(() => {
    const symbols = useWatchlistStore((state) => state.symbols);
    renders.push(symbols);
    return { symbols, toggle: useWatchlistStore((state) => state.toggle) };
  });
  return { result, unmount, firstRender: renders[0] };
}

test('the watchlist is saved under `watchlist`, and a store loaded afresh has its tickers, in the order they were added, on its first render', async () => {
  const before = await loadWatchlist();
  act(() => {
    for (const symbol of ['MSFT', 'AAPL', 'NVDA', 'AAPL', 'AAPL']) {
      before.result.current.toggle(symbol);
    }
  });
  // AAPL, removed and added again, is the newest.
  const added = ['MSFT', 'NVDA', 'AAPL'];
  expect(before.result.current.symbols).toStrictEqual(added);
  expect(localStorage.getItem('watchlist')).toBe(savedWatchlist(added));
  before.unmount();

  const { firstRender } = await loadWatchlist();
  expect(firstRender).toStrictEqual(added);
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
    value: savedWatchlist(['AAPL', 'MSFT', 'AAPL']),
    expected: ['AAPL', 'MSFT'],
  },
])(
  'a saved value of $saved loads as $expected, with no error',
  async ({ value, expected }) => {
    localStorage.setItem('watchlist', value);
    const consoleError = vi.spyOn(console, 'error');

    const { firstRender } = await loadWatchlist();

    expect(firstRender).toStrictEqual(expected);
    expect(consoleError).not.toHaveBeenCalled();
  },
);

test("another tab's change of the watchlist shows here at once, and a change here then keeps it: new tickers, their removal, a clear of the whole storage", async () => {
  const { result } = await loadWatchlist();
  expect(result.current.symbols).toStrictEqual([]);

  saveWatchlistInAnotherTab(['MSFT', 'AAPL']);
  expect(result.current.symbols).toStrictEqual(['MSFT', 'AAPL']);

  // This tab saves its whole list, the other tab's tickers in it.
  act(() => {
    result.current.toggle('NVDA');
  });
  expect(localStorage.getItem('watchlist')).toBe(
    savedWatchlist(['MSFT', 'AAPL', 'NVDA']),
  );

  // Another tab removes them.
  act(() => {
    localStorage.removeItem('watchlist');
    window.dispatchEvent(new StorageEvent('storage', { key: 'watchlist' }));
  });
  expect(result.current.symbols).toStrictEqual([]);

  // Another tab clears the whole storage: the event has no key.
  saveWatchlistInAnotherTab(['NVDA']);
  expect(result.current.symbols).toStrictEqual(['NVDA']);
  act(() => {
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
  });
  expect(result.current.symbols).toStrictEqual([]);
});
