import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import type { Manager } from 'socket.io-client';
import { expect, test, vi } from 'vitest';

import { routes } from './routes';

// The path of every Socket.IO connection an attempt was made to open, watched
// from before the app's modules load, so that a socket that connects on
// import shows here too. Kept in an array of its own: Vitest clears a mock's
// calls before each test. No attempt goes through, so a test opens nothing
// even when it fails.
const connectionAttempts = await vi.hoisted(async () => {
  const socketIo = await import('socket.io-client');
  const attempts: string[] = [];
  vi.spyOn(socketIo.Manager.prototype, 'open').mockImplementation(function (
    this: Manager,
  ) {
    attempts.push(String(this.opts.path));
    return this;
  });
  return attempts;
});

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

test('/ shows the asset list page inside the layout', () => {
  renderAt('/');

  const header = screen.getByRole('banner');
  within(header).getByRole('link', { name: 'Mini Trading App' });
  within(header).getByRole('button', { name: /^Switch to \w+ theme$/ });
  within(screen.getByRole('main')).getByRole('heading', {
    level: 1,
    name: 'Assets',
  });
});

test('the layout renders the connection indicator in the header, and rendering the app opens no connection', () => {
  renderAt('/');

  within(screen.getByRole('banner')).getByRole('status');
  expect(connectionAttempts).toStrictEqual([]);
});

test.each(['AAPL', 'BRK.B', 'aapl'])(
  '/assets/%s shows the detail page headed by the ticker as written',
  (symbol) => {
    renderAt(`/assets/${symbol}`);

    within(screen.getByRole('main')).getByRole('heading', {
      level: 1,
      name: symbol,
    });
  },
);

test('an unknown address shows "Page not found" with a link to the asset list', () => {
  renderAt('/no-such-page');

  const main = within(screen.getByRole('main'));
  main.getByRole('heading', { level: 1, name: 'Page not found' });
  const link = main.getByRole('link', { name: 'Go to the asset list' });
  expect(link.getAttribute('href')).toBe('/');
});

test("the app's name in the header leads from the detail page to the asset list", async () => {
  renderAt('/assets/AAPL');

  fireEvent.click(
    within(screen.getByRole('banner')).getByRole('link', {
      name: 'Mini Trading App',
    }),
  );

  await screen.findByRole('heading', { level: 1, name: 'Assets' });
});
