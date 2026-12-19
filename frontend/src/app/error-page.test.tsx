import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, expect, test, vi } from 'vitest';

import { routes } from './routes';

// The stock list page throws while rendering, inside the real routes.
vi.mock('@/features/stock-list', () => ({
  StockListPage: () => {
    throw new Error('The stock list failed to render');
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
});

test('a page that throws shows "Something went wrong" inside the layout', () => {
  // React and React Router log the caught error; here it is expected.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const router = createMemoryRouter(routes, { initialEntries: ['/'] });
  render(<RouterProvider router={router} />);

  within(screen.getByRole('banner')).getByRole('link', {
    name: 'Mini Trading App',
  });
  const main = within(screen.getByRole('main'));
  main.getByRole('heading', { level: 1, name: 'Something went wrong' });
  const link = main.getByRole('link', { name: 'Go to the stock list' });
  expect(link.getAttribute('href')).toBe('/');
});
