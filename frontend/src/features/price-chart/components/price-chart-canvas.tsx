import {
  AreaSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import type { Candle } from 'shared';

import { useTheme } from '@/shared/theme';

import { chartOptions } from '../constants';
import { chartHeight } from '../styles';
import type { Trend } from '../types';
import { lastPointToUpdate, toPoint } from '../utils';

interface ChartView {
  chart: IChartApi;
  series: ISeriesApi<'Area'>;
}

// One of the chart's colour variables in index.css, as the theme's class on
// <html> sets it now. The library parses no oklch, so the chart has
// variables of its own.
function readColour(name: string) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

/**
 * The line of the candles' closes, the area under it filled, the whole
 * period in view, in the colours of the change's trend. It draws the
 * difference from what it drew: docs/stages/08.2-price-chart.md, "The chart
 * draws the difference".
 */
export function PriceChartCanvas({
  candles,
  trend,
}: {
  candles: readonly Candle[];
  trend: Trend;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<ChartView>(undefined);
  // The candles the series shows, as the cache held them.
  const drawnRef = useRef<readonly Candle[]>([]);
  const { theme } = useTheme();

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) {
      return;
    }
    const chart = createChart(container, chartOptions);
    // Without the last value's label on the price scale: its text would
    // fall below AA on some of the line's colours, and the page shows the
    // price above.
    const series = chart.addSeries(AreaSeries, {
      lineWidth: 2,
      lastValueVisible: false,
    });
    viewRef.current = { chart, series };
    drawnRef.current = [];
    return () => {
      viewRef.current = undefined;
      chart.remove();
    };
  }, []);

  // The colours are read again when the theme changes, after useTheme has
  // set its class: the chart's own with the theme alone, the line's also
  // when the change crosses zero.
  useEffect(() => {
    const view = viewRef.current;
    if (view === undefined) {
      return;
    }
    const axis = readColour('--chart-axis');
    const grid = readColour('--chart-grid');
    const crosshairLine = { color: axis, labelBackgroundColor: axis };
    view.chart.applyOptions({
      layout: { textColor: axis },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: grid },
      timeScale: { borderColor: grid },
      crosshair: { vertLine: crosshairLine, horzLine: crosshairLine },
    });
  }, [theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (view === undefined) {
      return;
    }
    const fill = readColour(`--chart-${trend}-fill`);
    view.series.applyOptions({
      lineColor: readColour(`--chart-${trend}`),
      topColor: fill,
      bottomColor: fill,
    });
  }, [theme, trend]);

  useEffect(() => {
    const view = viewRef.current;
    if (view === undefined) {
      return;
    }
    const point = lastPointToUpdate(drawnRef.current, candles);
    if (point === undefined) {
      view.series.setData(candles.map(toPoint));
      view.chart.timeScale().fitContent();
    } else {
      // The same time: the series changes its last point.
      view.series.update(toPoint(point));
    }
    drawnRef.current = candles;
  }, [candles]);

  return <div ref={containerRef} className={`w-full ${chartHeight}`} />;
}
