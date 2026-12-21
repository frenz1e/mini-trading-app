import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { toggleFavorite } from '@/entities/favorite';
import { FailedRefetch } from '@/test/failed-refetch';
import { savedFavorites, saveFavoritesInAnotherTab } from '@/test/favorites';
import { answer, pendingRequest, stubFetch } from '@/test/fetch';
import { fakeAsset } from '@/test/fixtures';
import { spyOnHolds } from '@/test/held-tickers';

import { renderWatchlist, STRIP_WIDTH } from '../test-helpers';

afterEach(() => {
  // The favourites live in the app's one store for the whole file: empty
  // after each test.
  saveFavoritesInAnotherTab([]);
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function getWatchlist() {
  return screen.getByRole('navigation', { name: 'Watchlist' });
}

function queryWatchlist() {
  return screen.queryByRole('navigation', { name: 'Watchlist' });
}

test('the strip shows the starred assets in the order they were starred, each with its ticker and its price, linked to its page', async () => {
  stubFetch(
    answer({
      assets: [
        fakeAsset('AAPL', { price: 190 }),
        fakeAsset('BRK.B', { price: 338.12 }),
        fakeAsset('NVDA', { price: 1106 }),
      ],
    }),
  );
  renderWatchlist();

  // Not in the answer's order.
  act(() => {
    for (const symbol of ['NVDA', 'AAPL', 'BRK.B']) {
      toggleFavorite(symbol);
    }
  });

  const strip = within(getWatchlist());
  const items = await strip.findAllByRole('listitem');
  const expected = [
    ['NVDA', '$1,106.00'],
    ['AAPL', '$190.00'],
    ['BRK.B', '$338.12'],
  ];
  expect(items).toHaveLength(expected.length);
  expected.forEach(([symbol, price], index) => {
    const item = within(items[index]);
    item.getByText(symbol);
    item.getByText(price);
    expect(item.getByRole('link').getAttribute('href')).toBe(
      `/assets/${symbol}`,
    );
  });
});

const count = 1_000;
const assets = Array.from({ length: count }, (_, index) =>
  fakeAsset(`T${String(index).padStart(4, '0')}`),
);

// Every item is 128 px wide, and the strip's view STRIP_WIDTH.
const itemWidth = 128;
const overscan = 4;

// The indexes of the items that should be rendered with the strip scrolled
// to `scrollLeft`: those in view, and 4 more each way.
function expectedItems(scrollLeft: number): number[] {
  const firstShown = Math.floor(scrollLeft / itemWidth);
  const lastShown = Math.ceil((scrollLeft + STRIP_WIDTH) / itemWidth) - 1;
  const first = Math.max(firstShown - overscan, 0);
  const last = Math.min(lastShown + overscan, count - 1);
  return Array.from({ length: last - first + 1 }, (_, item) => first + item);
}

// Scrolls the strip sideways, as the user does: jsdom keeps the scrollLeft
// it is given, and the virtualiser reads it on the scroll event.
function scrollStripTo(scrollLeft: number) {
  const scroller = within(getWatchlist()).getByRole('list').parentElement;
  if (scroller === null) {
    throw new Error("The items' list has no scroll element");
  }
  scroller.scrollLeft = scrollLeft;
  fireEvent.scroll(scroller);
}

// The rendered items are exactly `indexes`, each showing its own asset, at
// its place among all the starred, and holding its ticker.
function expectRendered(indexes: number[], held: () => string[]) {
  const items = within(getWatchlist()).getAllByRole('listitem');
  expect(items.map((item) => item.getAttribute('aria-posinset'))).toStrictEqual(
    indexes.map((index) => String(index + 1)),
  );
  for (const item of items) {
    expect(item.getAttribute('aria-setsize')).toBe(String(count));
  }
  const symbols = indexes.map((index) => assets[index].symbol);
  expect(
    items.map((item) => within(item).getByRole('link').getAttribute('href')),
  ).toStrictEqual(symbols.map((symbol) => `/assets/${symbol}`));
  expect(held()).toStrictEqual(symbols);
}

test('with 1,000 tickers starred, only the items in view and the overscan are rendered and hold their tickers, the strip states their number and each item its position, and scrolling sideways changes the tickers held', async () => {
  const held = spyOnHolds();
  stubFetch(answer({ assets }));
  saveFavoritesInAnotherTab(assets.map((asset) => asset.symbol));
  renderWatchlist();

  // The strip is as wide as every item, so it scrolls to the last.
  const list = await within(getWatchlist()).findByRole('list');
  expect(list.style.width).toBe(`${String(count * itemWidth)}px`);

  // The 6 items in view and 4 after them.
  expect(expectedItems(0)).toHaveLength(10);
  expectRendered(expectedItems(0), held);

  // Item 501 at the start: the 6 in view and 4 each way.
  scrollStripTo(500 * itemWidth);
  expect(expectedItems(500 * itemWidth)).toHaveLength(14);
  expectRendered(expectedItems(500 * itemWidth), held);

  // The end of the strip: the last item is rendered.
  const end = count * itemWidth - STRIP_WIDTH;
  scrollStripTo(end);
  expect(expectedItems(end).at(-1)).toBe(count - 1);
  expectRendered(expectedItems(end), held);

  scrollStripTo(0);
  expectRendered(expectedItems(0), held);
});

test('with no tickers saved there is no strip, while the answer loads or after it comes; with tickers saved that the answer does not hold, the strip is there with no items, and the tickers stay saved', async () => {
  const { request, respond } = pendingRequest();
  stubFetch(request);
  renderWatchlist();

  expect(queryWatchlist()).toBeNull();

  respond(Response.json({ assets: [fakeAsset('AAPL'), fakeAsset('MSFT')] }));
  // Shown at once: by the saved tickers, not by the answer.
  saveFavoritesInAnotherTab(['GONE']);
  const strip = getWatchlist();
  expect(within(strip).queryByRole('listitem')).toBeNull();

  act(() => {
    toggleFavorite('MSFT');
  });
  // The answer has come: MSFT's item shows.
  const items = await within(strip).findAllByRole('listitem');
  expect(
    items.map((item) => within(item).getByRole('link').getAttribute('href')),
  ).toStrictEqual(['/assets/MSFT']);
  expect(localStorage.getItem('favorites')).toBe(
    savedFavorites(['GONE', 'MSFT']),
  );

  act(() => {
    toggleFavorite('MSFT');
  });
  expect(getWatchlist()).toBe(strip);
  expect(within(strip).queryByRole('listitem')).toBeNull();
  expect(localStorage.getItem('favorites')).toBe(savedFavorites(['GONE']));

  saveFavoritesInAnotherTab([]);
  expect(queryWatchlist()).toBeNull();
});

test('with tickers saved, the strip is there with no items while the answer loads and after it fails: the page shows the loading and the error', async () => {
  saveFavoritesInAnotherTab(['AAPL', 'MSFT']);
  const { request, respond } = pendingRequest();
  stubFetch(request);
  renderWatchlist(<FailedRefetch />);
  const strip = getWatchlist();

  expect(strip.textContent).toBe('');

  respond(
    Response.json(
      { error: { code: 'INTERNAL_ERROR', message: 'The market failed' } },
      { status: 500 },
    ),
  );
  // The failure has reached the strip: it reads the same query.
  await screen.findByText('The refetch failed');
  expect(getWatchlist()).toBe(strip);
  expect(strip.textContent).toBe('');
  expect(within(strip).queryByRole('listitem')).toBeNull();
});
