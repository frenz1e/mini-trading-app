import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, expect, test, vi } from 'vitest';

import { fakeAsset } from '@/test/fixtures';
import { spyOnHolds } from '@/test/held-tickers';

import { AssetListRows } from './asset-list-rows';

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
// to `scrollY` and the list starting `listTop` px down the page: those the
// window shows, and 8 more each way.
function expectedRows(scrollY: number, listTop = 0): number[] {
  const firstShown = Math.floor((scrollY - listTop) / rowHeight);
  const lastShown =
    Math.ceil((scrollY + window.innerHeight - listTop) / rowHeight) - 1;
  const first = Math.max(firstShown - overscan, 0);
  const last = Math.min(lastShown + overscan, count - 1);
  return Array.from({ length: last - first + 1 }, (_, row) => first + row);
}

function scrollWindowTo(scrollY: number) {
  vi.stubGlobal('scrollY', scrollY);
  fireEvent.scroll(window);
}

// jsdom has no ResizeObserver. Stubs one whose observers are told of a
// resize of an element they observe when the returned function is called
// with it, as the browser tells them after a layout. Restored by
// `vi.unstubAllGlobals`.
function stubResizeObserver() {
  const observers = new Set<FakeResizeObserver>();
  class FakeResizeObserver implements ResizeObserver {
    readonly #callback: ResizeObserverCallback;
    readonly #targets = new Set<Element>();
    constructor(callback: ResizeObserverCallback) {
      this.#callback = callback;
      observers.add(this);
    }
    observe(target: Element) {
      this.#targets.add(target);
    }
    unobserve(target: Element) {
      this.#targets.delete(target);
    }
    disconnect() {
      this.#targets.clear();
    }
    resized(target: Element) {
      if (this.#targets.has(target)) {
        this.#callback([], this);
      }
    }
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  return (target: Element) => {
    act(() => {
      for (const observer of observers) {
        observer.resized(target);
      }
    });
  };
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
    { path: '/', element: <AssetListRows assets={assets} /> },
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

test('when the content above the list changes height after it mounts, the list measures where it starts again, and the rows rendered, holding their tickers, follow it', () => {
  const held = spyOnHolds();
  const resized = stubResizeObserver();
  const router = createMemoryRouter([
    { path: '/', element: <AssetListRows assets={assets} /> },
  ]);
  render(<RouterProvider router={router} />);
  const list = screen.getByRole('list');
  // The content above the list, which jsdom does not lay out: the list
  // tells where it starts in the window from it.
  let above = 0;
  vi.spyOn(list, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, above - window.scrollY, 0, count * rowHeight),
  );
  scrollWindowTo(500 * rowHeight);
  expectRendered(expectedRows(500 * rowHeight), held);

  // 300 px of content come above the list, and the page grows with them.
  above = 300;
  resized(document.body);
  expect(expectedRows(500 * rowHeight, above)).not.toStrictEqual(
    expectedRows(500 * rowHeight),
  );
  expectRendered(expectedRows(500 * rowHeight, above), held);

  // They go again.
  above = 0;
  resized(document.body);
  expectRendered(expectedRows(500 * rowHeight), held);
});
