import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, expect, test, vi } from 'vitest';

import { stubFetch } from '@/test/fetch';

import { routes } from './routes';

// The asset list page throws while rendering, inside the real routes.
vi.mock('@/pages/asset-list', () => ({
  AssetListPage: () => {
    throw new Error('The asset list failed to render');
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('a page that throws shows "Something went wrong" inside the layout', () => {
  // React and React Router log the caught error; here it is expected.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  // The layout's watchlist reads the asset list's query; its request stays
  // unanswered.
  stubFetch(() => new Promise<Response>(() => undefined));
  const router = createMemoryRouter(routes, { initialEntries: ['/'] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  within(screen.getByRole('banner')).getByRole('link', {
    name: 'Mini Trading App',
  });
  const main = within(screen.getByRole('main'));
  main.getByRole('heading', { level: 1, name: 'Something went wrong' });
  const link = main.getByRole('link', { name: 'Go to the asset list' });
  expect(link.getAttribute('href')).toBe('/');
});
