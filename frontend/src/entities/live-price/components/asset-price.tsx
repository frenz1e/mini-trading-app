import { cn } from 'cn';
import type { Asset } from 'shared';

import { formatPrice } from '@/shared/lib/format-price';

import { useCurrentPrice } from '../hooks/use-current-price';

// The asset's current price, coloured by the direction of its last change:
// up when it rose from the previous price, down when it fell, and the text
// colour while there is no previous price. The colour alone tells the
// direction: docs/ARCHITECTURE.md, "Frontend: the theme". The list's rows
// and the watchlist's items show it alike. The price holds the ticker while
// it is mounted, so a tick re-renders this price alone, not the row or the
// item around it.
export function AssetPrice({ asset }: { asset: Asset }) {
  const { price, previousPrice } = useCurrentPrice(asset);

  return (
    <span
      className={cn(
        'shrink-0 font-medium tabular-nums',
        previousPrice !== undefined && price > previousPrice && 'text-up',
        previousPrice !== undefined && price < previousPrice && 'text-down',
      )}
    >
      {formatPrice(price, asset.currency)}
    </span>
  );
}
