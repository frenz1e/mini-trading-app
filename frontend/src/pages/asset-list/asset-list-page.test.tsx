import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { livePrices } from '@/entities/live-price';
import { FailedRefetch } from '@/test/failed-refetch';
import { answer, pendingRequest, stubFetch } from '@/test/fetch';
import { fakeAsset } from '@/test/fixtures';

import { renderAssetListPage } from './test-helpers';

afterEach(() => {
  livePrices.store.setState(livePrices.store.getInitialState(), true);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const apple = fakeAsset('AAPL', { name: 'Apple Inc.', price: 190 });

// The placeholder rows, in the block hidden from assistive technology, or
// none. The rows' star icons are hidden too, and are not placeholders.
function placeholders() {
  return document.querySelector('div[aria-hidden="true"]')?.children ?? [];
}

function loadingStatus() {
  return screen.getByRole('status').textContent;
}

test("the rows show the ticker, the name and the formatted price of each asset, in the answer's order; a row links to its detail, and BRK.B opens the detail headed BRK.B, with its name", async () => {
  const fetchMock = stubFetch(
    answer({
      assets: [
        fakeAsset('MSFT', { name: 'Microsoft Corporation', price: 338.12 }),
        fakeAsset('SAP', { name: 'SAP SE', currency: 'EUR', price: 190.5 }),
        fakeAsset('BRK.B', { name: 'Berkshire Hathaway Inc.', price: 1106 }),
      ],
    }),
  );
  renderAssetListPage();

  const rows = await screen.findAllByRole('listitem');
  expect(fetchMock).toHaveBeenCalledWith('/api/assets', expect.anything());
  const expected = [
    ['MSFT', 'Microsoft Corporation', '$338.12'],
    ['SAP', 'SAP SE', '€190.50'],
    ['BRK.B', 'Berkshire Hathaway Inc.', '$1,106.00'],
  ];
  expect(rows).toHaveLength(expected.length);
  expected.forEach(([symbol, name, price], index) => {
    const row = within(rows[index]);
    row.getByText(symbol);
    row.getByText(name);
    row.getByText(price);
  });

  const link = within(rows[2]).getByRole('link');
  expect(link.getAttribute('href')).toBe('/assets/BRK.B');
  fireEvent.click(link);
  await screen.findByRole('heading', { level: 1, name: 'BRK.B' });
  screen.getByText('Berkshire Hathaway Inc.');
});

test("a row's star adds the asset to the watchlist and removes it, pressed accordingly, and its click does not open the asset", async () => {
  stubFetch(answer({ assets: [apple, fakeAsset('MSFT')] }));
  const router = renderAssetListPage();
  const rows = await screen.findAllByRole('listitem');
  const star = within(rows[0]).getByRole('button', { name: 'Favorite AAPL' });
  const otherStar = within(rows[1]).getByRole('button', {
    name: 'Favorite MSFT',
  });
  expect(star.getAttribute('aria-pressed')).toBe('false');

  fireEvent.click(star);
  expect(star.getAttribute('aria-pressed')).toBe('true');
  expect(otherStar.getAttribute('aria-pressed')).toBe('false');
  // The star is not inside the row's link: the list stays.
  expect(router.state.location.pathname).toBe('/');
  screen.getByRole('heading', { level: 1, name: 'Assets' });

  fireEvent.click(star);
  expect(star.getAttribute('aria-pressed')).toBe('false');
  expect(router.state.location.pathname).toBe('/');
});

test('Back from a page that does not read the list, after more than 5 minutes there, shows the rows from the cache, without the placeholders', async () => {
  // TanStack Query collects a query left without observers after its
  // gcTime, 5 minutes by default, on a timer. An asset's page reads the
  // list's query too and keeps it observed, so the time is spent on "Page
  // not found", which does not. The faked clock still moves with the real
  // one, which Testing Library's waits need.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  stubFetch(answer({ assets: [apple] }));
  const router = renderAssetListPage();
  await screen.findByRole('listitem');

  await act(() => router.navigate('/no-such-page'));
  screen.getByRole('heading', { level: 1, name: 'Page not found' });
  act(() => {
    vi.advanceTimersByTime(6 * 60_000);
  });

  await act(() => router.navigate(-1));
  within(screen.getByRole('listitem')).getByText('$190.00');
  expect(placeholders()).toHaveLength(0);
  expect(loadingStatus()).toBe('');
});

test('while the request is pending, the placeholders and the loading status show', () => {
  stubFetch(() => new Promise<Response>(() => undefined));
  renderAssetListPage();

  screen.getByRole('heading', { level: 1, name: 'Assets' });
  expect(loadingStatus()).toBe('Loading assets…');
  expect(placeholders()).toHaveLength(8);
  expect(screen.queryByRole('list')).toBeNull();
});

test.each<[string, () => Promise<Response>]>([
  ['no answer', () => Promise.reject(new TypeError('Failed to fetch'))],
  [
    'an error body',
    answer(
      { error: { code: 'INTERNAL_ERROR', message: 'The market failed' } },
      500,
    ),
  ],
  ['a body that fails its schema', answer({ assets: [{ symbol: 'AAPL' }] })],
])(
  'with nothing to show, %s shows the error and "Try again", which shows the placeholders, then the list',
  async (_, failure) => {
    const fetchMock = stubFetch(failure);
    renderAssetListPage();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe("Couldn't load the assets.");
    expect(loadingStatus()).toBe('');
    expect(placeholders()).toHaveLength(0);

    const { request, respond } = pendingRequest();
    fetchMock.mockImplementation(request);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('Loading assets…');
    expect(placeholders()).toHaveLength(8);
    expect(screen.queryByRole('alert')).toBeNull();

    respond(Response.json({ assets: [apple] }));
    const row = await screen.findByRole('listitem');
    within(row).getByText('AAPL');
    expect(loadingStatus()).toBe('');
  },
);

test('a refetch that fails, such as on the window focus, keeps the list, and the live prices keep coming', async () => {
  const fetchMock = stubFetch(answer({ assets: [apple] }));
  renderAssetListPage(<FailedRefetch />);
  const row = await screen.findByRole('listitem');
  within(row).getByText('$190.00');

  fetchMock.mockImplementation(
    answer({ error: { code: 'INTERNAL_ERROR', message: 'Down' } }, 500),
  );
  // The tab comes back into view: TanStack Query refetches on focus.
  fireEvent(document, new Event('visibilitychange', { bubbles: true }));
  await screen.findByText('The refetch failed');
  expect(fetchMock).toHaveBeenCalledTimes(2);

  expect(screen.getByRole('listitem')).toBe(row);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(placeholders()).toHaveLength(0);

  act(() => {
    livePrices.store.setState({
      prices: new Map([['AAPL', { price: 191, time: 2_000 }]]),
    });
  });
  within(row).getByText('$191.00');
});

test('an empty answer shows "No assets."', async () => {
  stubFetch(answer({ assets: [] }));
  renderAssetListPage();

  await screen.findByText('No assets.');
  expect(screen.queryByRole('list')).toBeNull();
  expect(loadingStatus()).toBe('');
});
