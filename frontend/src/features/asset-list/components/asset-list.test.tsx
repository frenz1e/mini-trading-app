import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, expect, test, vi } from 'vitest';

import { livePrices } from '@/features/live-prices';
import { fakeAsset } from '@/test/fixtures';

import { AssetList } from './asset-list';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const count = 1_000;
const assets = Array.from({ length: count }, (_, index) =>
  fakeAsset(`T${String(index).padStart(4, '0')}`),
);

// jsdom lays nothing out: its window is 768 px tall, the list starts at the
// top of the page, and a row is 56 px.
const rowHeight = 56;
const overscan = 8;

// The indexes of the rows that should be rendered with the window scrolled
// to `scrollY`: those the window shows, and 8 more each way.
function expectedRows(scrollY: number): number[] {
  const firstShown = Math.floor(scrollY / rowHeight);
  const lastShown = Math.ceil((scrollY + window.innerHeight) / rowHeight) - 1;
  const first = Math.max(firstShown - overscan, 0);
  const last = Math.min(lastShown + overscan, count - 1);
  return Array.from({ length: last - first + 1 }, (_, row) => first + row);
}

// Counts the holders of each ticker in place of the live prices' hold, and
// gives a function that returns the tickers held now, sorted.
function spyOnHolds() {
  const holds = new Map<string, number>();
  vi.spyOn(livePrices, 'hold').mockImplementation((symbol) => {
    holds.set(symbol, (holds.get(symbol) ?? 0) + 1);
    let released = false;
    return () => {
      if (!released) {
        released = true;
        holds.set(symbol, (holds.get(symbol) ?? 0) - 1);
      }
    };
  });
  return () =>
    [...holds]
      .filter(([, holders]) => holders > 0)
      .map(([symbol]) => symbol)
      .sort();
}

function scrollWindowTo(scrollY: number) {
  vi.stubGlobal('scrollY', scrollY);
  fireEvent.scroll(window);
}

// The rendered rows are exactly `indexes`, each showing its own asset, at
// its place in the whole list, and holding its ticker.
function expectRendered(indexes: number[], held: () => string[]) {
  const rows = screen.getAllByRole('listitem');
  expect(rows.map((row) => row.getAttribute('aria-posinset'))).toStrictEqual(
    indexes.map((index) => String(index + 1)),
  );
  for (const row of rows) {
    expect(row.getAttribute('aria-setsize')).toBe(String(count));
  }
  const symbols = indexes.map((index) => assets[index].symbol);
  expect(
    rows.map((row) => within(row).getByRole('link').getAttribute('href')),
  ).toStrictEqual(symbols.map((symbol) => `/assets/${symbol}`));
  expect(held()).toStrictEqual(symbols);
}

test('with 1,000 assets, only the rows of the window and the overscan are rendered and hold their tickers, the list states its size and each row its position, and scrolling changes the tickers held', () => {
  const held = spyOnHolds();
  const router = createMemoryRouter([
    { path: '/', element: <AssetList assets={assets} /> },
  ]);
  render(<RouterProvider router={router} />);

  // The page is as tall as every row, so the window scrolls to the last.
  expect(screen.getByRole('list').style.height).toBe(
    `${String(count * rowHeight)}px`,
  );

  // The 14 rows of the window and 8 below it.
  expect(expectedRows(0)).toHaveLength(22);
  expectRendered(expectedRows(0), held);

  // Row 501 at the top: the window's 14 rows and 8 each way.
  scrollWindowTo(500 * rowHeight);
  expect(expectedRows(500 * rowHeight)).toHaveLength(30);
  expectRendered(expectedRows(500 * rowHeight), held);

  // The end of the page, as End jumps to: the last row is rendered.
  const end = count * rowHeight - window.innerHeight;
  scrollWindowTo(end);
  expect(expectedRows(end).at(-1)).toBe(count - 1);
  expectRendered(expectedRows(end), held);

  scrollWindowTo(0);
  expectRendered(expectedRows(0), held);
});
