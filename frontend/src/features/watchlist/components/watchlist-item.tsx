import { generatePath, Link } from 'react-router';
import type { Asset } from 'shared';

import { AssetPrice } from '@/entities/live-price';

// What an item of the watchlist shows: the ticker, cut when long, and the
// live price, which stays whole, linked to the asset's detail as a row is.
// The list places the item and gives it its width.
export function WatchlistItem({ asset }: { asset: Asset }) {
  return (
    <Link
      to={generatePath('/assets/:symbol', { symbol: asset.symbol })}
      className="flex h-full items-center gap-2 rounded-md px-3 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <span className="min-w-0 truncate font-medium">{asset.symbol}</span>
      <AssetPrice asset={asset} />
    </Link>
  );
}
