import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import type { Manager } from 'socket.io-client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { answer, stubFetch } from '@/test/fetch';
import { fakeAsset } from '@/test/fixtures';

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

// The asset list's request gets one asset.
beforeEach(() => {
  stubFetch(answer({ assets: [fakeAsset('AAPL')] }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  // A client of the test's own, as the app has one: nothing is cached
  // between tests, and a failed request is not retried.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test('/ shows the asset list inside the layout', async () => {
  renderAt('/');

  const header = screen.getByRole('banner');
  within(header).getByRole('link', { name: 'Mini Trading App' });
  within(header).getByRole('button', { name: /^Switch to \w+ theme$/ });
  const main = within(screen.getByRole('main'));
  main.getByRole('heading', { level: 1, name: 'Assets' });
  const row = await main.findByRole('listitem');
  expect(within(row).getByRole('link').getAttribute('href')).toBe(
    '/assets/AAPL',
  );
});

test('the layout renders the connection indicator in the header, and rendering the app opens no connection', async () => {
  renderAt('/');
  // The list's rows hold their tickers, which must not connect either.
  await screen.findByRole('listitem');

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
  await screen.findByRole('listitem');
});
