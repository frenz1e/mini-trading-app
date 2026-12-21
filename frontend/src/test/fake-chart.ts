import type {
  AreaData,
  AreaSeriesPartialOptions,
  ChartOptions,
  DeepPartial,
} from 'lightweight-charts';

type Draw =
  | { method: 'setData'; points: AreaData[] }
  | { method: 'update'; point: AreaData };

// What a chart was given, in order, recorded by `createFakeChart`.
interface FakeChart {
  options: DeepPartial<ChartOptions>[];
  seriesOptions: AreaSeriesPartialOptions[];
  draws: Draw[];
  // How many times the whole period was brought into view.
  fits: number;
  removed: boolean;
}

// Every chart created since the test began, the latest last. A test file
// clears it after each test.
export const charts: FakeChart[] = [];

/**
 * Stands for lightweight-charts' `createChart`, which jsdom cannot run: it
 * has no canvas. Records what the chart and its one series are given, in
 * the shape the price chart uses. Given to it through `vi.mock` in place of
 * the library's own.
 */
export function createFakeChart(
  _container: HTMLElement | string,
  options?: DeepPartial<ChartOptions>,
) {
  const chart: FakeChart = {
    options: options === undefined ? [] : [options],
    seriesOptions: [],
    draws: [],
    fits: 0,
    removed: false,
  };
  charts.push(chart);
  return {
    applyOptions(next: DeepPartial<ChartOptions>) {
      chart.options.push(next);
    },
    addSeries(_definition: unknown, seriesOptions?: AreaSeriesPartialOptions) {
      if (seriesOptions !== undefined) {
        chart.seriesOptions.push(seriesOptions);
      }
      return {
        applyOptions(next: AreaSeriesPartialOptions) {
          chart.seriesOptions.push(next);
        },
        setData(points: AreaData[]) {
          chart.draws.push({ method: 'setData', points });
        },
        update(point: AreaData) {
          chart.draws.push({ method: 'update', point });
        },
      };
    },
    timeScale() {
      return {
        fitContent() {
          chart.fits += 1;
        },
      };
    },
    remove() {
      chart.removed = true;
    },
  };
}

// The chart on the page: the latest one, unless it was removed.
export function shownChart(): FakeChart | undefined {
  const chart = charts.at(-1);
  return chart?.removed === false ? chart : undefined;
}

// The points the series shows after its draws, as the library keeps them:
// `setData` replaces them, `update` changes the point of its time or adds
// it after the last.
export function shownPoints(chart: FakeChart): AreaData[] {
  let points: AreaData[] = [];
  for (const draw of chart.draws) {
    if (draw.method === 'setData') {
      points = draw.points;
    } else if (points.at(-1)?.time === draw.point.time) {
      points = [...points.slice(0, -1), draw.point];
    } else {
      points = [...points, draw.point];
    }
  }
  return points;
}

// The colours the chart was given last: an option given once stays until
// another value replaces it.
export function shownColours(chart: FakeChart) {
  let line: string | undefined;
  let fill: string | undefined;
  for (const options of chart.seriesOptions) {
    line = options.lineColor ?? line;
    fill = options.topColor ?? fill;
  }
  let text: string | undefined;
  let grid: string | undefined;
  for (const options of chart.options) {
    text = options.layout?.textColor ?? text;
    grid = options.grid?.horzLines?.color ?? grid;
  }
  return { line, fill, text, grid };
}

// The chart's colour variables, as index.css defines them, with values that
// name their theme: jsdom does not load index.css. Removed by the returned
// function.
export function defineChartColours() {
  const style = document.createElement('style');
  const variables = (theme: string) =>
    ['up', 'down', 'flat']
      .flatMap((trend) => [
        `--chart-${trend}: ${theme}-${trend};`,
        `--chart-${trend}-fill: ${theme}-${trend}-fill;`,
      ])
      .concat(`--chart-axis: ${theme}-axis;`, `--chart-grid: ${theme}-grid;`)
      .join(' ');
  style.textContent = [
    `:root { ${variables('light')} }`,
    `.dark { ${variables('dark')} }`,
  ].join('\n');
  document.head.append(style);
  return () => {
    style.remove();
  };
}

// The points of the chart on the page, or undefined with none.
export function chartPoints(): AreaData[] | undefined {
  const chart = shownChart();
  return chart === undefined ? undefined : shownPoints(chart);
}
