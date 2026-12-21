import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';

import { Button } from '@/shared/ui/button';
import {
  charts,
  chartPoints,
  defineChartColours,
  shownChart,
  shownColours,
} from '@/test/fake-chart';
import {
  settled,
  socket,
  startTicks,
  stubHistories,
  tick,
} from '@/test/price-history';

import { PriceChart } from './price-chart';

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

vi.mock('@/shared/ui/button', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/shared/ui/button')>();
  return { ...original, Button: vi.fn(original.Button) };
});

let removeColours: () => void;
beforeAll(() => {
  removeColours = defineChartColours();
});
afterAll(() => {
  removeColours();
});

// The app's live prices outlive a test, and a tick may reach their store
// after its test ends: each test has a ticker of its own.
afterEach(() => {
  cleanup();
  socket.drop();
  vi.unstubAllGlobals();
  charts.length = 0;
});

function renderChart(symbol: string, price = 103.5) {
  const { asset, requests } = stubHistories(symbol, { price });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <PriceChart asset={asset} />
    </QueryClientProvider>,
  );
  return { requests };
}

// The line's colour and its fill, or undefined with no chart.
function lineColours() {
  const chart = shownChart();
  if (chart === undefined) {
    return undefined;
  }
  const { line, fill } = shownColours(chart);
  return { line, fill };
}

// The placeholders, hidden from assistive technology.
function placeholders() {
  return document.querySelectorAll('[aria-hidden="true"]');
}

test('a tick moves the last point, or adds the next and drops the oldest: the number of points stays, and the change counts from the new first point', async () => {
  renderChart('AAPL');
  await startTicks('AAPL');
  await screen.findByText('+$3.50 (+3.50%)');
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual([
      { time: 0, value: 101 },
      { time: 60, value: 102 },
      { time: 120, value: 103.5 },
    ]);
  });

  vi.mocked(Button).mockClear();
  tick('AAPL', 104, 170_000);
  await screen.findByText('+$4.00 (+4.00%)');
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual([
      { time: 0, value: 101 },
      { time: 60, value: 102 },
      { time: 120, value: 104 },
    ]);
  });

  expect(Button).not.toHaveBeenCalled();

  // The next minute: the first point is now the one that opened at 101.
  tick('AAPL', 99, 185_000);
  await screen.findByText('-$2.00 (-1.98%)');
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual([
      { time: 60, value: 102 },
      { time: 120, value: 104 },
      { time: 180, value: 99 },
    ]);
  });
});

test('1D, then 1W, then back to 1D: 1D shows at once with the ticks it took meanwhile, with no request', async () => {
  const { requests } = renderChart('MSFT');
  await startTicks('MSFT');
  await screen.findByText('+$3.50 (+3.50%)');
  expect(
    screen.getByRole('button', { name: '1D' }).getAttribute('aria-pressed'),
  ).toBe('true');

  fireEvent.click(screen.getByRole('button', { name: '1W' }));
  await screen.findByText('+$13.50 (+15.00%)');
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual([
      { time: 0, value: 95 },
      { time: 120, value: 103.5 },
    ]);
  });
  expect(requests('1W')).toBe(1);

  // Taken by both periods, the shown one and the one cached.
  tick('MSFT', 104, 170_000);
  await screen.findByText('+$14.00 (+15.56%)');
  await waitFor(() => {
    expect(chartPoints()).toStrictEqual([
      { time: 0, value: 95 },
      { time: 120, value: 104 },
    ]);
  });

  fireEvent.click(screen.getByRole('button', { name: '1D' }));
  screen.getByText('+$4.00 (+4.00%)');
  expect(placeholders()).toHaveLength(0);
  expect(chartPoints()).toStrictEqual([
    { time: 0, value: 101 },
    { time: 60, value: 102 },
    { time: 120, value: 104 },
  ]);
  await settled();
  expect(requests('1D')).toBe(1);
  expect(requests('1W')).toBe(1);
});

test('the change in amount and percent, signed and coloured, zero in the text colour, and the line in its colour', async () => {
  // At the open of the day's first point.
  renderChart('AMZN', 100);
  await startTicks('AMZN');
  const zero = await screen.findByText('$0.00 (0.00%)');
  expect(zero.classList.contains('text-up')).toBe(false);
  expect(zero.classList.contains('text-down')).toBe(false);
  await waitFor(() => {
    expect(lineColours()).toStrictEqual({
      line: 'light-flat',
      fill: 'light-flat-fill',
    });
  });

  // The change and the line's colour follow the same price.
  tick('AMZN', 102.15, 170_000);
  const up = await screen.findByText('+$2.15 (+2.15%)');
  expect(up.classList.contains('text-up')).toBe(true);
  await waitFor(() => {
    expect(lineColours()).toStrictEqual({
      line: 'light-up',
      fill: 'light-up-fill',
    });
  });

  tick('AMZN', 98, 175_000);
  const down = await screen.findByText('-$2.00 (-2.00%)');
  expect(down.classList.contains('text-down')).toBe(true);
  await waitFor(() => {
    expect(lineColours()).toStrictEqual({
      line: 'light-down',
      fill: 'light-down-fill',
    });
  });
  // One chart, its colour changed in place.
  expect(charts).toHaveLength(1);
});
