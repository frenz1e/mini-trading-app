import { act, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { AssetPrice, livePrices } from '@/entities/live-price';
import { answer, stubFetch } from '@/test/fetch';
import { fakeAsset } from '@/test/fixtures';
import { saveWatchlistInAnotherTab } from '@/test/watchlist';

import { renderWatchlist } from '../test-helpers';
import { Watchlist } from './watchlist';
import { WatchlistItem } from './watchlist-item';
import { WatchlistList } from './watchlist-list';

// The strip, its list, its items and their prices, each wrapped to record
// its own renders. A Profiler cannot tell them apart: one around an item
// also reports a render of the price inside it. The list renders each
// item's positioned element around the item, so those are recorded with it.
// The price is the live-price entity's, whose other exports stay as they
// are.
vi.mock('./watchlist', async (importOriginal) => {
  const original = await importOriginal<typeof import('./watchlist')>();
  return { Watchlist: vi.fn(original.Watchlist) };
});
vi.mock('./watchlist-list', async (importOriginal) => {
  const original = await importOriginal<typeof import('./watchlist-list')>();
  return { WatchlistList: vi.fn(original.WatchlistList) };
});
vi.mock('./watchlist-item', async (importOriginal) => {
  const original = await importOriginal<typeof import('./watchlist-item')>();
  return { WatchlistItem: vi.fn(original.WatchlistItem) };
});
vi.mock('@/entities/live-price', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('@/entities/live-price')>();
  return { ...original, AssetPrice: vi.fn(original.AssetPrice) };
});

// What rendered since the mocks were last cleared.
function rendered() {
  const items = vi.mocked(WatchlistItem).mock.calls;
  const prices = vi.mocked(AssetPrice).mock.calls;
  return new Set([
    ...vi.mocked(Watchlist).mock.calls.map(() => 'strip'),
    ...vi.mocked(WatchlistList).mock.calls.map(() => 'list'),
    ...items.map(([{ asset }]) => `item ${asset.symbol}`),
    ...prices.map(([{ asset }]) => `price ${asset.symbol}`),
  ]);
}

interface PricePoint {
  price: number;
  time: number;
}

// A ticker's latest tick, and the latest earlier point with another price
// once the store knows one.
interface Tick extends PricePoint {
  previous?: PricePoint;
}

// As a frame's update leaves the store: a new object for a ticker whose
// price changed, the same object for the others.
function setPrices(prices: [string, Tick][]) {
  act(() => {
    livePrices.store.setState({ prices: new Map(prices) });
  });
}

// The direction the price's colour tells, or none: the theme's `up` and
// `down`.
function colour(price: HTMLElement) {
  if (price.classList.contains('text-up')) {
    return 'up';
  }
  return price.classList.contains('text-down') ? 'down' : 'none';
}

afterEach(() => {
  saveWatchlistInAnotherTab([]);
  localStorage.clear();
  livePrices.store.setState(livePrices.store.getInitialState(), true);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

test("a tick changes its item's price and re-renders that price alone: not its item, not the other items, not the strip; the price is coloured by the direction of its last change, as in the list", async () => {
  stubFetch(
    answer({
      assets: [
        fakeAsset('AAPL', { price: 190 }),
        fakeAsset('MSFT', { price: 400 }),
        fakeAsset('NVDA', { price: 120 }),
      ],
    }),
  );
  saveWatchlistInAnotherTab(['AAPL', 'MSFT', 'NVDA']);
  renderWatchlist();
  const items = await within(
    screen.getByRole('navigation', { name: 'Watchlist' }),
  ).findAllByRole('listitem');
  expect(rendered()).toStrictEqual(
    new Set([
      'strip',
      'list',
      'item AAPL',
      'item MSFT',
      'item NVDA',
      'price AAPL',
      'price MSFT',
      'price NVDA',
    ]),
  );
  expect(colour(within(items[0]).getByText('$190.00'))).toBe('none');

  // Higher than the answer's price.
  const microsoft = { price: 401, time: 2_000 };
  setPrices([
    ['AAPL', { price: 191, time: 2_000 }],
    ['MSFT', microsoft],
  ]);
  expect(colour(within(items[0]).getByText('$191.00'))).toBe('up');
  expect(colour(within(items[1]).getByText('$401.00'))).toBe('up');
  vi.clearAllMocks();

  // Lower than the previous price; MSFT's entry stays the same object.
  setPrices([
    [
      'AAPL',
      { price: 189.5, time: 3_000, previous: { price: 191, time: 2_000 } },
    ],
    ['MSFT', microsoft],
  ]);

  expect(colour(within(items[0]).getByText('$189.50'))).toBe('down');
  expect(rendered()).toStrictEqual(new Set(['price AAPL']));
});
