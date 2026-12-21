import { PlaceholderBar } from '@/shared/ui/placeholder-bar';

import { chartHeight } from '../styles';

// Stands for the chart while the history loads, at the chart's size.
export function PriceChartPlaceholder() {
  return <PlaceholderBar className={`w-full ${chartHeight}`} />;
}
