import { chartHeight, placeholder } from '../styles';

// Stands for the chart while the history loads, at the chart's size.
export function PriceChartPlaceholder() {
  return (
    <div
      aria-hidden="true"
      className={`w-full ${chartHeight} ${placeholder}`}
    />
  );
}
