// Helpers of the asset list's tests, imported by tests only.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { NotFoundPage } from '@/components/not-found-page';
import { AssetDetailPage } from '@/features/asset-detail';

import { AssetListPage } from './components/asset-list-page';

// The list page at `/`, the detail page at its address and "Page not found"
// at any other, with a query client of their own that does not retry.
// `children` render next to the router, inside the same client. Returns the
// router, to go back with.
export function renderAssetListPage(children?: ReactNode) {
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
      {children}
    </QueryClientProvider>,
  );
  return router;
}
