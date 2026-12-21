import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import type { Manager } from 'socket.io-client';
import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';

import { answer, pendingRequest, stubFetch } from '@/test/fetch';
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

// The asset list's request, which an asset's page makes too, gets one asset.
beforeEach(() => {
  stubFetch(answer({ assets: [fakeAsset('AAPL')] }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// Returns the router, to read the address from.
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
  return router;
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

test.each(['AAPL', 'BRK.B'])(
  "/assets/%s shows the asset's page inside the layout, headed by the ticker as written",
  async (symbol) => {
    stubFetch(answer({ assets: [fakeAsset('AAPL'), fakeAsset('BRK.B')] }));
    renderAt(`/assets/${symbol}`);

    const main = within(screen.getByRole('main'));
    main.getByRole('heading', { level: 1, name: symbol });
    await main.findByText(`${symbol} Inc.`);
  },
);

// The answer holds AAPL only, and tickers match exactly.
test.each(['NOPE', 'aapl'])(
  '/assets/%s, a ticker the answer does not hold, shows "Page not found" inside the layout, and the address stays',
  async (symbol) => {
    const router = renderAt(`/assets/${symbol}`);

    within(screen.getByRole('banner')).getByRole('link', {
      name: 'Mini Trading App',
    });
    const main = within(screen.getByRole('main'));
    await main.findByRole('heading', { level: 1, name: 'Page not found' });
    const link = main.getByRole('link', { name: 'Go to the asset list' });
    expect(link.getAttribute('href')).toBe('/');
    expect(main.queryByRole('heading', { name: symbol })).toBeNull();
    expect(router.state.location.pathname).toBe(`/assets/${symbol}`);
  },
);

test('an unknown address shows "Page not found" with a link to the asset list', () => {
  renderAt('/no-such-page');

  const main = within(screen.getByRole('main'));
  main.getByRole('heading', { level: 1, name: 'Page not found' });
  const link = main.getByRole('link', { name: 'Go to the asset list' });
  expect(link.getAttribute('href')).toBe('/');
});

test("the asset page's star, once the asset is known, adds the asset to the watchlist and removes it, and the list's row and the strip follow, the strip there only while the watchlist holds tickers; there is no star while the asset loads or for an unknown ticker", async () => {
  // jsdom lays nothing out: the watchlist's scroll element gets a width,
  // without which its virtualiser shows no item. Restored on its own: the
  // spy on the socket above must outlive the test.
  const width = vi
    .spyOn(Element.prototype, 'clientWidth', 'get')
    .mockReturnValue(1_000);
  onTestFinished(() => {
    width.mockRestore();
  });
  const { request, respond } = pendingRequest();
  const fetchMock = stubFetch(request);
  const router = renderAt('/assets/AAPL');
  const main = within(screen.getByRole('main'));
  const queryWatchlist = () =>
    screen.queryByRole('navigation', { name: 'Watchlist' });

  main.getByRole('heading', { level: 1, name: 'AAPL' });
  expect(main.queryByRole('button', { name: 'Favorite AAPL' })).toBeNull();

  respond(Response.json({ assets: [fakeAsset('AAPL')] }));
  // The refetches from now on get answers of their own: a body is read once.
  fetchMock.mockImplementation(answer({ assets: [fakeAsset('AAPL')] }));
  const star = await main.findByRole('button', { name: 'Favorite AAPL' });
  expect(star.getAttribute('aria-pressed')).toBe('false');
  expect(queryWatchlist()).toBeNull();

  fireEvent.click(star);
  expect(star.getAttribute('aria-pressed')).toBe('true');
  const watchlist = within(
    screen.getByRole('navigation', { name: 'Watchlist' }),
  );
  expect(watchlist.getByRole('link').getAttribute('href')).toBe('/assets/AAPL');

  await act(() => router.navigate('/'));
  const row = await main.findByRole('listitem');
  expect(
    within(row)
      .getByRole('button', { name: 'Favorite AAPL' })
      .getAttribute('aria-pressed'),
  ).toBe('true');

  await act(() => router.navigate(-1));
  const pageStar = main.getByRole('button', { name: 'Favorite AAPL' });
  expect(pageStar.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(pageStar);
  expect(pageStar.getAttribute('aria-pressed')).toBe('false');
  expect(queryWatchlist()).toBeNull();

  await act(() => router.navigate('/'));
  expect(
    within(await main.findByRole('listitem'))
      .getByRole('button', { name: 'Favorite AAPL' })
      .getAttribute('aria-pressed'),
  ).toBe('false');

  // The answer holds AAPL only.
  await act(() => router.navigate('/assets/NOPE'));
  await main.findByRole('heading', { level: 1, name: 'Page not found' });
  expect(main.queryByRole('button')).toBeNull();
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
