import {
  ColorType,
  TickMarkType,
  type ChartOptions,
  type DeepPartial,
  type Time,
} from 'lightweight-charts';

// Point times go in as UTC seconds, and these show them in the user's time
// zone, Intl's default; the UI is in English. Shifting the times by the
// zone's offset instead would give two points one time when the clocks go
// back, which the library rejects.
const crosshairTime = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const tickMarkTimes: Record<TickMarkType, Intl.DateTimeFormat> = {
  [TickMarkType.Year]: new Intl.DateTimeFormat('en-US', { year: 'numeric' }),
  [TickMarkType.Month]: new Intl.DateTimeFormat('en-US', { month: 'short' }),
  [TickMarkType.DayOfMonth]: new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
  }),
  [TickMarkType.Time]: new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }),
  [TickMarkType.TimeWithSeconds]: new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }),
};

// What does not change with the theme or the data. The colours come from
// the theme, when it is known: the component reads them from the document.
export const chartOptions: DeepPartial<ChartOptions> = {
  autoSize: true,
  layout: {
    // The page's background shows through, in either theme.
    background: { type: ColorType.Solid, color: 'transparent' },
    // The library's licence asks for attribution; the logo is its own way.
    attributionLogo: true,
  },
  // Every time is a number: the points' times are.
  localization: {
    locale: 'en-US',
    timeFormatter: (time: Time) =>
      typeof time === 'number' ? crosshairTime.format(time * 1000) : '',
  },
  timeScale: {
    timeVisible: true,
    // The whole period stays in view as the chart's width changes.
    lockVisibleTimeRangeOnResize: true,
    tickMarkFormatter: (time: Time, type: TickMarkType) =>
      typeof time === 'number' ? tickMarkTimes[type].format(time * 1000) : null,
  },
  // The wheel and a swipe over the chart scroll the page; the crosshair
  // stays.
  handleScroll: false,
  handleScale: false,
};
