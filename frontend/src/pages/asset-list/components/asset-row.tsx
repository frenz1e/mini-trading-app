import { generatePath, Link } from 'react-router';
import type { Asset } from 'shared';

import { AssetPrice } from '@/entities/live-price';
import { FavoriteToggle } from '@/features/toggle-favorite';

// What a row shows: the star, then the ticker and the name, linked to the
// asset's detail, and the price. The star and the link are siblings: a
// button inside a link is invalid HTML, and its click would open the asset.
// The whole row lights up while the link is hovered; the star has a hover of
// its own. The list places the row.
export function AssetRow({ asset }: { asset: Asset }) {
  return (
    <div className="flex h-full items-center rounded-md pl-1.5 has-[a:hover]:bg-muted">
      <FavoriteToggle symbol={asset.symbol} />
      <Link
        // The ticker as the answer has it. generatePath encodes it for the
        // path and React Router decodes it back, so tickers such as BRK.B
        // reach the detail as they are.
        to={generatePath('/assets/:symbol', { symbol: asset.symbol })}
        className="flex h-full min-w-0 flex-1 items-center justify-between gap-4 rounded-md pr-3 pl-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <div className="min-w-0">
          <div className="truncate font-medium">{asset.symbol}</div>
          <div className="truncate text-sm text-muted-foreground">
            {asset.name}
          </div>
        </div>
        <AssetPrice asset={asset} />
      </Link>
    </div>
  );
}
