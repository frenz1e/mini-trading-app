import type { Asset } from 'shared';

import { useCurrentPrice } from '@/entities/live-price';
import { formatPrice } from '@/shared/lib/format-price';
import { cn } from '@/shared/lib/utils';

// The asset's current price, coloured by the direction of its last change:
// up when it rose from the previous price, down when it fell, and the text
// colour while there is no previous price. The colour alone tells the
// direction: docs/stages/07-asset-list.md, "The direction is told by colour
// alone". The cell holds the ticker while it is mounted, so a tick
// re-renders this cell alone, not its row.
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
