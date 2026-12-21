import { act, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { AssetPrice, livePrices } from '@/entities/live-price';
import { FavoriteToggle } from '@/features/toggle-favorite';
import { answer, stubFetch } from '@/test/fetch';
import { fakeAsset } from '@/test/fixtures';

import { renderAssetListPage } from './test-helpers';
import { AssetList } from './components/asset-list';
import { AssetRow } from './components/asset-row';

// The screen's list, its rows, their stars and their price cells, each
// wrapped to record its own renders. A Profiler cannot tell them apart: one
// around a row also reports a render of the star and the price cell inside
// it. Nothing is memoised, so a render of the page re-renders the list and is
// recorded with it. The list renders each row's positioned item around the
// row, so those are recorded with the list too. The star is the toggle-favorite
// feature's and the price cell the live-price entity's, whose other exports
// stay as they are.
vi.mock('./components/asset-list', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('./components/asset-list')>();
  return { AssetList: vi.fn(original.AssetList) };
});
vi.mock('./components/asset-row', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('./components/asset-row')>();
  return { AssetRow: vi.fn(original.AssetRow) };
});
vi.mock('@/entities/live-price', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('@/entities/live-price')>();
  return { ...original, AssetPrice: vi.fn(original.AssetPrice) };
});
vi.mock('@/features/toggle-favorite', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('@/features/toggle-favorite')>();
  return { ...original, FavoriteToggle: vi.fn(original.FavoriteToggle) };
});

// What rendered since the mocks were last cleared. A set: the price cell
// sets its colour while rendering, which React follows with a second pass of
// the same render.
function rendered() {
  const rows = vi.mocked(AssetRow).mock.calls;
  const stars = vi.mocked(FavoriteToggle).mock.calls;
  const prices = vi.mocked(AssetPrice).mock.calls;
  return new Set([
    ...vi.mocked(AssetList).mock.calls.map(() => 'list'),
    ...rows.map(([{ asset }]) => `row ${asset.symbol}`),
    ...stars.map(([{ symbol }]) => `star ${symbol}`),
    ...prices.map(([{ asset }]) => `price ${asset.symbol}`),
  ]);
}

// As a frame's update leaves the store: a new object for a ticker whose
// price changed, the same object for the others.
function setPrices(prices: Map<string, { price: number; time: number }>) {
  act(() => {
    livePrices.store.setState({ prices });
  });
}

afterEach(() => {
  livePrices.store.setState(livePrices.store.getInitialState(), true);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test("a tick changes its row's price and re-renders that price cell alone: not its row, not its star, not the other rows, not the screen", async () => {
  stubFetch(
    answer({
      assets: [
        fakeAsset('AAPL', { price: 190 }),
        fakeAsset('MSFT', { price: 400 }),
        fakeAsset('NVDA', { price: 120 }),
      ],
    }),
  );
  renderAssetListPage();
  const rows = await screen.findAllByRole('listitem');
  expect(rendered()).toStrictEqual(
    new Set([
      'list',
      'row AAPL',
      'row MSFT',
      'row NVDA',
      'star AAPL',
      'star MSFT',
      'star NVDA',
      'price AAPL',
      'price MSFT',
      'price NVDA',
    ]),
  );

  const microsoft = { price: 401, time: 2_000 };
  setPrices(
    new Map([
      ['AAPL', { price: 191, time: 2_000 }],
      ['MSFT', microsoft],
    ]),
  );
  within(rows[1]).getByText('$401.00');
  vi.clearAllMocks();

  setPrices(
    new Map([
      ['AAPL', { price: 192.5, time: 3_000 }],
      ['MSFT', microsoft],
    ]),
  );

  within(rows[0]).getByText('$192.50');
  expect(rendered()).toStrictEqual(new Set(['price AAPL']));
});
