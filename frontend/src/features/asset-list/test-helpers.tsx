// Helpers of the asset list's tests, imported by tests only.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { AssetList } from './components/asset-list';

// The list at `/`, inside a router, which its rows' links need, with a query
// client of its own that does not retry. `children` render next to the
// router, inside the same client. Returns the router, to read the address
// from.
export function renderAssetList(children?: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter([{ path: '/', Component: AssetList }]);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      {children}
    </QueryClientProvider>,
  );
  return router;
}
