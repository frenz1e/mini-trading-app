import { act, render, renderHook } from '@testing-library/react';
import type { Candle } from 'shared';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';

import { useTheme } from '@/shared/theme';
import {
  charts,
  defineChartColours,
  shownChart,
  shownColours,
  shownPoints,
} from '@/test/fake-chart';

import { PriceChartCanvas } from './price-chart-canvas';

// jsdom has no canvas: the chart is the recording fake of the test helpers.
vi.mock('lightweight-charts', async (importOriginal) => {
  const { createFakeChart } = await import('@/test/fake-chart');
  return {
    ...(await importOriginal<typeof import('lightweight-charts')>()),
    createChart: createFakeChart,
  };
});

let removeColours: () => void;
beforeAll(() => {
  removeColours = defineChartColours();
});
afterAll(() => {
  removeColours();
});

// The theme is the user's choice from the first toggle on: the test's own
// goes back to the light theme, and nothing stays saved.
afterEach(() => {
  const { result, unmount } = renderHook(() => useTheme());
  act(() => {
    result.current.setTheme('light');
  });
  unmount();
  localStorage.clear();
  charts.length = 0;
});

function candle(time: number, close: number): Candle {
  return { time, open: close, high: close, low: close, close };
}

// Three points a minute apart, as the cache holds them.
const first = candle(0, 100);
const second = candle(60_000, 101);
const third = candle(120_000, 102);

test('the chart updates the last point with `update`, and redraws with `setData` after a shift or a fresh history', () => {
  const { rerender } = render(
    <PriceChartCanvas candles={[first, second, third]} trend="up" />,
  );
  const chart = shownChart();
  if (chart === undefined) {
    throw new Error('No chart is shown');
  }
  expect(chart.draws).toStrictEqual([
    {
      method: 'setData',
      points: [
        { time: 0, value: 100 },
        { time: 60, value: 101 },
        { time: 120, value: 102 },
      ],
    },
  ]);
  expect(chart.fits).toBe(1);

  // A tick moves the last point: the others keep their objects.
  const moved = candle(120_000, 103);
  rerender(<PriceChartCanvas candles={[first, second, moved]} trend="up" />);
  expect(chart.draws.slice(1)).toStrictEqual([
    { method: 'update', point: { time: 120, value: 103 } },
  ]);
  expect(chart.fits).toBe(1);

  // A tick opens the next point, and the oldest drops out.
  const next = candle(180_000, 104);
  rerender(<PriceChartCanvas candles={[second, moved, next]} trend="up" />);
  expect(chart.draws.slice(2)).toStrictEqual([
    {
      method: 'setData',
      points: [
        { time: 60, value: 101 },
        { time: 120, value: 103 },
        { time: 180, value: 104 },
      ],
    },
  ]);
  expect(chart.fits).toBe(2);

  // A fresh history that changed only the last point: structural sharing
  // keeps the others' objects.
  const fresher = candle(180_000, 104.5);
  rerender(<PriceChartCanvas candles={[second, moved, fresher]} trend="up" />);
  expect(chart.draws.slice(3)).toStrictEqual([
    { method: 'update', point: { time: 180, value: 104.5 } },
  ]);
  expect(chart.fits).toBe(2);

  // A fresh history that changed an earlier point.
  rerender(
    <PriceChartCanvas
      candles={[candle(60_000, 101.5), moved, fresher]}
      trend="up"
    />,
  );
  expect(chart.draws.slice(4)).toStrictEqual([
    {
      method: 'setData',
      points: [
        { time: 60, value: 101.5 },
        { time: 120, value: 103 },
        { time: 180, value: 104.5 },
      ],
    },
  ]);
  expect(chart.fits).toBe(3);
  expect(shownPoints(chart)).toStrictEqual([
    { time: 60, value: 101.5 },
    { time: 120, value: 103 },
    { time: 180, value: 104.5 },
  ]);
  expect(charts).toHaveLength(1);
});

test("another theme gives the chart its colours, and the line keeps the trend; another trend changes the line's alone", () => {
  const { result } = renderHook(() => useTheme());
  const candles = [first, second, third];
  const { rerender } = render(
    <PriceChartCanvas candles={candles} trend="up" />,
  );
  const chart = shownChart();
  if (chart === undefined) {
    throw new Error('No chart is shown');
  }
  const chartOptionsGiven = chart.options.length;
  rerender(<PriceChartCanvas candles={candles} trend="down" />);
  expect(chart.options).toHaveLength(chartOptionsGiven);
  expect(shownColours(chart)).toStrictEqual({
    line: 'light-down',
    fill: 'light-down-fill',
    text: 'light-axis',
    grid: 'light-grid',
  });

  act(() => {
    result.current.setTheme('dark');
  });
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect(shownColours(chart)).toStrictEqual({
    line: 'dark-down',
    fill: 'dark-down-fill',
    text: 'dark-axis',
    grid: 'dark-grid',
  });

  act(() => {
    result.current.setTheme('light');
  });
  expect(shownColours(chart)).toStrictEqual({
    line: 'light-down',
    fill: 'light-down-fill',
    text: 'light-axis',
    grid: 'light-grid',
  });
  // The same chart all along, its points drawn once.
  expect(charts).toHaveLength(1);
  expect(chart.draws).toHaveLength(1);
});
