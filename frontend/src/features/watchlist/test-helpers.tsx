// Helpers of the watchlist's tests, imported by tests only.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { vi } from 'vitest';

import { Watchlist } from './components/watchlist';

// The width of the strip's view in the tests, in px: six items.
export const STRIP_WIDTH = 768;

// The watchlist at any address, with a query client of its own that does
// not retry. `children` render next to it, inside the same client and
// router.
export function renderWatchlist(children?: ReactNode) {
  // jsdom lays nothing out: every element is 0 px wide, and the virtualiser
  // shows no item in a view of no width. Every element, the strip's scroll
  // element among them, reports STRIP_WIDTH instead, until
  // `vi.restoreAllMocks`.
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(
    STRIP_WIDTH,
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter([
    {
      path: '*',
      element: (
        <>
          <Watchlist />
          {children}
        </>
      ),
    },
  ]);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
