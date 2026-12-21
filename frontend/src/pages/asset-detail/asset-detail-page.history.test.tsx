import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, expect, test, vi } from 'vitest';

import { AssetListPage } from '@/pages/asset-list';
import { answer, pendingRequest } from '@/test/fetch';
import { charts, chartPoints, shownChart } from '@/test/fake-chart';
import {
  day,
  historyAddress,
  settled,
  socket,
  startTicks,
  stubHistories,
  tick,
} from '@/test/price-history';

import { AssetDetailPage } from './asset-detail-page';

vi.mock('socket.io-client', async () => {
  const { socket } = await import('@/test/price-history');
  return { io: () => socket };
});

// jsdom has no canvas: the chart is the recording fake of the test helpers.
vi.mock('lightweight-charts', async (importOriginal) => {
  const { createFakeChart } = await import('@/test/fake-chart');
  return {
    ...(await importOriginal<typeof import('lightweight-charts')>()),
    createChart: createFakeChart,
  };
});

// The app's live prices outlive a test, and a tick may reach their store
// after its test ends: each test has a ticker of its own.
afterEach(() => {
  cleanup();
  socket.drop();
  vi.unstubAllGlobals();
  charts.length = 0;
});

function renderPage(
  symbol: string,
  options?: {
    answers?: Map<string, () => Promise<Response>>;
    others?: string[];
  },
) {
  const { answers, requests } = stubHistories(symbol, options);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: '/', Component: AssetListPage },
      { path: '/assets/:symbol', Component: AssetDetailPage },
    ],
    { initialEntries: [`/assets/${symbol}`] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, answers, requests };
}

// The placeholders, blocks hidden from assistive technology. The star's icon
// is hidden too, and is not a placeholder.
function placeholders() {
  return document.querySelectorAll('div[aria-hidden="true"]');
}

test("another asset's page opens on 1D and requests that asset's day", async () => {
  const { router, requests } = renderPage('TSLA', { others: ['META'] });
  await startTicks('TSLA');
  await screen.findByText('+$3.50 (+3.50%)');
  fireEvent.click(screen.getByRole('button', { name: '1W' }));
  await screen.findByText('+$13.50 (+15.00%)');
  expect(
    screen.getByRole('button', { name: '1W' }).getAttribute('aria-pressed'),
  ).toBe('true');

  await act(() => router.navigate('/assets/META'));
  await screen.findByRole('heading', { level: 1, name: 'META' });
  expect(
    screen.getByRole('button', { name: '1D' }).getAttribute('aria-pressed'),
  ).toBe('true');
  expect(
    screen.getByRole('button', { name: '1W' }).getAttribute('aria-pressed'),
  ).toBe('false');
  await startTicks('META');
  await waitFor(() => {
    expect(requests('1D', 'META')).toBe(1);
  });
  await screen.findByText('+$3.50 (+3.50%)');
  expect(requests('1W', 'META')).toBe(0);
});

test('leaving the page and coming back: the old line shows without ticks, then the fresh one; a failed refresh shows "Couldn\'t update the chart." and "Try again" over the old line', async () => {
  const { router, answers, requests } = renderPage('GOOG');
  await startTicks('GOOG');
  const old = [
    { time: 0, value: 101 },
    { time: 60, value: 102 },
    { time: 120, value: 103.5 },
  ];
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual(old);
  });

  await act(() => router.navigate('/'));
  await screen.findByRole('listitem');
  const { request, respond } = pendingRequest();
  answers.set(historyAddress('GOOG', '1D'), request);
  await act(() => router.navigate('/assets/GOOG'));

  // At once, as it was; a tick, which also proves the ticks flow if the
  // list let the ticker go, does not move it.
  expect(chartPoints()).toStrictEqual(old);
  tick('GOOG', 104, 170_000);
  await waitFor(() => {
    expect(requests('1D')).toBe(2);
  });
  await settled();
  expect(chartPoints()).toStrictEqual(old);
  expect(screen.queryByRole('alert')).toBeNull();

  // The fresh history, with the tick that came while it loaded.
  respond(
    Response.json({
      ...day,
      asOf: 160_000,
      candles: [
        day.candles[0],
        { ...day.candles[1], high: 102.2, close: 102.2 },
        { ...day.candles[2], high: 103.8, close: 103.8 },
      ],
    }),
  );
  const fresh = [
    { time: 0, value: 101 },
    { time: 60, value: 102.2 },
    { time: 120, value: 104 },
  ];
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual(fresh);
  });

  await act(() => router.navigate('/'));
  await screen.findByRole('listitem');
  answers.set(
    historyAddress('GOOG', '1D'),
    answer({ error: { code: 'INTERNAL_ERROR', message: 'Down' } }, 500),
  );
  await act(() => router.navigate('/assets/GOOG'));
  tick('GOOG', 105, 175_000);

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toBe("Couldn't update the chart.");
  screen.getByRole('button', { name: 'Try again' });
  expect(chartPoints()).toStrictEqual(fresh);
  expect(placeholders()).toHaveLength(0);

  answers.set(historyAddress('GOOG', '1D'), answer(day));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => {
    expect(screen.queryByRole('alert')).toBeNull();
  });
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual(old);
  });
});

test('loading shows the placeholders and the status; an error shows the message, the price stays live, and "Try again" loads again', async () => {
  const answers = new Map([
    [
      historyAddress('NVDA', '1D'),
      answer({ error: { code: 'INTERNAL_ERROR', message: 'Down' } }, 500),
    ],
  ]);
  renderPage('NVDA', { answers });
  await screen.findByText('NVDA Inc.');

  expect(screen.getByText('Loading the chart…').getAttribute('role')).toBe(
    'status',
  );
  // The change's and the chart's.
  expect(placeholders()).toHaveLength(2);
  expect(shownChart()).toBeUndefined();

  await startTicks('NVDA');
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toBe("Couldn't load the chart.");
  expect(placeholders()).toHaveLength(0);
  expect(screen.queryByText(/%\)$/)).toBeNull();
  expect(screen.queryByText('Loading the chart…')).toBeNull();
  screen.getByText('$103.50');

  tick('NVDA', 105, 170_000);
  await screen.findByText('$105.00');

  const { request, respond } = pendingRequest();
  answers.set(historyAddress('NVDA', '1D'), request);
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('Loading the chart…');
  expect(placeholders()).toHaveLength(2);
  expect(screen.queryByRole('alert')).toBeNull();

  respond(Response.json(day));
  await screen.findByText('+$5.00 (+5.00%)');
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual([
      { time: 0, value: 101 },
      { time: 60, value: 102 },
      { time: 120, value: 103.5 },
    ]);
  });
  expect(placeholders()).toHaveLength(0);
});
