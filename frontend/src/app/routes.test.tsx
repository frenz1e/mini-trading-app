import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { expect, test } from 'vitest';

import { routes } from './routes';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

test('/ shows the stock list page inside the layout', () => {
  renderAt('/');

  const header = screen.getByRole('banner');
  within(header).getByRole('link', { name: 'Mini Trading App' });
  within(header).getByRole('button', { name: /^Switch to \w+ theme$/ });
  within(screen.getByRole('main')).getByRole('heading', {
    level: 1,
    name: 'Stocks',
  });
});

test.each(['AAPL', 'BRK.B', 'aapl'])(
  '/stocks/%s shows the detail page headed by the ticker as written',
  (symbol) => {
    renderAt(`/stocks/${symbol}`);

    within(screen.getByRole('main')).getByRole('heading', {
      level: 1,
      name: symbol,
    });
  },
);

test('an unknown address shows "Page not found" with a link to the stock list', () => {
  renderAt('/no-such-page');

  const main = within(screen.getByRole('main'));
  main.getByRole('heading', { level: 1, name: 'Page not found' });
  const link = main.getByRole('link', { name: 'Go to the stock list' });
  expect(link.getAttribute('href')).toBe('/');
});

test("the app's name in the header leads from the detail page to the stock list", async () => {
  renderAt('/stocks/AAPL');

  fireEvent.click(
    within(screen.getByRole('banner')).getByRole('link', {
      name: 'Mini Trading App',
    }),
  );

  await screen.findByRole('heading', { level: 1, name: 'Stocks' });
});
