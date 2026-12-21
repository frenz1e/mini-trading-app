import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, expect, test, vi } from 'vitest';

import { livePrices } from '@/entities/live-price';
import { AssetListPage } from '@/pages/asset-list';
import { FailedRefetch } from '@/test/failed-refetch';
import { answer, pendingRequest, stubFetch } from '@/test/fetch';
import { fakeAsset } from '@/test/fixtures';

import { AssetDetailPage } from './asset-detail-page';

// The asset's part of the page alone. The price history under it holds the
// ticker too, and has placeholders and a status of its own: its tests are
// in asset-detail-page.history.test.tsx.
vi.mock('@/features/price-chart', () => ({ PriceChart: () => null }));

// The price reads the app's live prices, which never connect in tests: a
// test sets their store directly.
afterEach(() => {
  livePrices.store.setState(livePrices.store.getInitialState(), true);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const apple = fakeAsset('AAPL', { name: 'Apple Inc.', price: 190 });

// The asset list at `/` and the asset's page at its address, starting at
// `path`, with a query client of their own that does not retry: the two
// pages share its cache, as in the app. `children` render next to the
// router, inside the same client.
function renderAt(path: string, children?: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: '/', Component: AssetListPage },
      { path: '/assets/:symbol', Component: AssetDetailPage },
    ],
    { initialEntries: [path] },
  );
  const { unmount } = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      {children}
    </QueryClientProvider>,
  );
  return { router, unmount };
}

// The placeholders, blocks hidden from assistive technology: the page's two,
// for the name and the price, the list's one block of rows, or none. The
// stars' icons are hidden too, and are not placeholders.
function placeholders() {
  return document.querySelectorAll('div[aria-hidden="true"]');
}

function loadingStatus() {
  return screen.getByRole('status').textContent;
}

// Sets AAPL's entry in the store as a frame's update leaves it: the latest
// tick, and the latest earlier point with another price that the store
// keeps with it.
function tick(
  price: number,
  time: number,
  previous?: { price: number; time: number },
) {
  act(() => {
    livePrices.store.setState({
      prices: new Map([['AAPL', { price, time, previous }]]),
    });
  });
}

// The price is in the text colour: neither of the theme's colours for a
// price that went up or down.
function expectTextColour(text: string) {
  const { classList } = screen.getByText(text);
  expect(classList.contains('text-up')).toBe(false);
  expect(classList.contains('text-down')).toBe(false);
}

test('from the list, with the answer in the cache, the page shows the ticker, the name and the formatted price at once, without placeholders', async () => {
  const fetchMock = stubFetch(
    answer({
      assets: [
        fakeAsset('MSFT', { name: 'Microsoft Corporation', price: 338.12 }),
        apple,
      ],
    }),
  );
  renderAt('/');
  const rows = await screen.findAllByRole('listitem');

  // Any request from now on stays unanswered, so what the page shows can
  // come only from the cache.
  fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
  fireEvent.click(within(rows[1]).getByRole('link'));

  await screen.findByRole('heading', { level: 1, name: 'AAPL' });
  screen.getByText('Apple Inc.');
  screen.getByText('$190.00');
  expect(placeholders()).toHaveLength(0);
  expect(loadingStatus()).toBe('');
});

test('opened by its address, the page shows the heading, the placeholders and the status, then the name and the price; the list then shows from the cache', async () => {
  const { request, respond } = pendingRequest();
  const fetchMock = stubFetch(request);
  const { router } = renderAt('/assets/AAPL');

  screen.getByRole('heading', { level: 1, name: 'AAPL' });
  expect(loadingStatus()).toBe('Loading the asset…');
  expect(placeholders()).toHaveLength(2);
  expect(screen.queryByText('Apple Inc.')).toBeNull();
  expect(fetchMock).toHaveBeenCalledWith('/api/assets', expect.anything());

  respond(Response.json({ assets: [apple] }));
  await screen.findByText('Apple Inc.');
  screen.getByText('$190.00');
  expect(placeholders()).toHaveLength(0);
  expect(loadingStatus()).toBe('');

  // The list reads the same query, so it shows without waiting for an
  // answer.
  fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
  await act(() => router.navigate('/'));
  within(screen.getByRole('listitem')).getByText('$190.00');
  expect(placeholders()).toHaveLength(0);
  expect(loadingStatus()).toBe('');
});

test('a later tick changes the price, with no up or down colour, and the page holds the ticker while it is mounted', async () => {
  const release = vi.fn<() => void>();
  const hold = vi.spyOn(livePrices, 'hold').mockReturnValue(release);
  stubFetch(answer({ assets: [apple] }));
  const { unmount } = renderAt('/assets/AAPL');

  await screen.findByText('$190.00');
  expect(hold).toHaveBeenCalledOnce();
  expect(hold).toHaveBeenCalledWith('AAPL');

  // Higher than the answer's price, then lower than the previous one: the
  // list would show them up and down.
  tick(191, 2_000);
  expectTextColour('$191.00');
  tick(189.5, 3_000, { price: 191, time: 2_000 });
  expectTextColour('$189.50');

  expect(hold).toHaveBeenCalledOnce();
  expect(release).not.toHaveBeenCalled();
  unmount();
  expect(release).toHaveBeenCalledOnce();
});

test('an error with nothing to show shows the message and "Try again", which shows the placeholders, then the asset', async () => {
  const fetchMock = stubFetch(
    answer(
      { error: { code: 'INTERNAL_ERROR', message: 'The market failed' } },
      500,
    ),
  );
  renderAt('/assets/AAPL');

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toBe("Couldn't load the asset.");
  screen.getByRole('heading', { level: 1, name: 'AAPL' });
  expect(loadingStatus()).toBe('');
  expect(placeholders()).toHaveLength(0);

  const { request, respond } = pendingRequest();
  fetchMock.mockImplementation(request);
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('Loading the asset…');
  expect(placeholders()).toHaveLength(2);
  expect(screen.queryByRole('alert')).toBeNull();

  respond(Response.json({ assets: [apple] }));
  await screen.findByText('Apple Inc.');
  screen.getByText('$190.00');
  expect(loadingStatus()).toBe('');
});

test('a refetch that fails, such as on the window focus, keeps the asset, and its live price keeps coming', async () => {
  const fetchMock = stubFetch(answer({ assets: [apple] }));
  renderAt('/assets/AAPL', <FailedRefetch />);
  const price = await screen.findByText('$190.00');

  fetchMock.mockImplementation(
    answer({ error: { code: 'INTERNAL_ERROR', message: 'Down' } }, 500),
  );
  // The tab comes back into view: TanStack Query refetches on focus.
  fireEvent(document, new Event('visibilitychange', { bubbles: true }));
  await screen.findByText('The refetch failed');
  expect(fetchMock).toHaveBeenCalledTimes(2);

  screen.getByRole('heading', { level: 1, name: 'AAPL' });
  screen.getByText('Apple Inc.');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(placeholders()).toHaveLength(0);

  tick(191, 2_000);
  expect(screen.getByText('$191.00')).toBe(price);
});
