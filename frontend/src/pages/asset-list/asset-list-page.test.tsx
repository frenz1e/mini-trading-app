import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, expect, test, vi } from 'vitest';

import { livePrices } from '@/entities/live-price';
import { AssetDetailPage } from '@/pages/asset-detail';
import { NotFoundPage } from '@/pages/not-found-page';
import { answer, stubFetch } from '@/test/fetch';
import { fakeAsset } from '@/test/fixtures';

import { AssetListPage } from './asset-list-page';

afterEach(() => {
  livePrices.store.setState(livePrices.store.getInitialState(), true);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// The list page at `/`, the detail page at its address and "Page not found"
// at any other, with a query client of their own that does not retry.
// Returns the router, to go back with.
function renderAssetListPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter([
    { path: '/', Component: AssetListPage },
    { path: '/assets/:symbol', Component: AssetDetailPage },
    { path: '*', Component: NotFoundPage },
  ]);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

test('the page is headed "Assets", and a row opens its asset\'s detail: BRK.B opens the detail headed BRK.B, with its name', async () => {
  stubFetch(
    answer({
      assets: [
        fakeAsset('MSFT', { name: 'Microsoft Corporation', price: 338.12 }),
        fakeAsset('BRK.B', { name: 'Berkshire Hathaway Inc.', price: 1106 }),
      ],
    }),
  );
  renderAssetListPage();

  screen.getByRole('heading', { level: 1, name: 'Assets' });
  const rows = await screen.findAllByRole('listitem');
  fireEvent.click(within(rows[1]).getByRole('link'));

  await screen.findByRole('heading', { level: 1, name: 'BRK.B' });
  screen.getByText('Berkshire Hathaway Inc.');
});

test('Back from a page that does not read the list, after more than 5 minutes there, shows the rows from the cache, without the placeholders', async () => {
  // TanStack Query collects a query left without observers after its
  // gcTime, 5 minutes by default, on a timer. An asset's page reads the
  // list's query too and keeps it observed, so the time is spent on "Page
  // not found", which does not. The faked clock still moves with the real
  // one, which Testing Library's waits need.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  stubFetch(answer({ assets: [fakeAsset('AAPL', { price: 190 })] }));
  const router = renderAssetListPage();
  await screen.findByRole('listitem');

  await act(() => router.navigate('/no-such-page'));
  screen.getByRole('heading', { level: 1, name: 'Page not found' });
  act(() => {
    vi.advanceTimersByTime(6 * 60_000);
  });

  await act(() => router.navigate(-1));
  within(screen.getByRole('listitem')).getByText('$190.00');
  // The placeholder rows are in a block hidden from assistive technology.
  expect(document.querySelector('div[aria-hidden="true"]')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('');
});
