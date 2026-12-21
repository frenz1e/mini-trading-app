import { Link } from 'react-router';
import type { Asset } from 'shared';

import { assetPath } from '@/entities/asset';
import { AssetPrice } from '@/entities/live-price';

// What an item of the watchlist shows: the ticker, cut when long, and the
// live price, which stays whole, linked to the asset's detail as a row is.
// The list places the item and gives it its width, ITEM_WIDTH, which counts
// this padding and gap: keep in step.
export function WatchlistItem({ asset }: { asset: Asset }) {
  return (
    <Link
      to={assetPath(asset.symbol)}
      className="flex h-full items-center gap-1.5 rounded-md px-2 text-xs outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <span className="min-w-0 truncate font-medium">{asset.symbol}</span>
      <AssetPrice asset={asset} />
    </Link>
  );
}
