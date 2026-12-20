import { generatePath, Link } from 'react-router';
import type { Asset } from 'shared';

import { AssetPrice } from './asset-price';

// What a row shows: the ticker and the name, linked to the asset's detail,
// and the price. The list places the row.
export function AssetRow({ asset }: { asset: Asset }) {
  return (
    <Link
      // The ticker as the answer has it. generatePath encodes it for the
      // path and React Router decodes it back, so tickers such as BRK.B
      // reach the detail as they are.
      to={generatePath('/assets/:symbol', { symbol: asset.symbol })}
      className="flex h-full items-center justify-between gap-4 rounded-md px-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <div className="min-w-0">
        <div className="truncate font-medium">{asset.symbol}</div>
        <div className="truncate text-sm text-muted-foreground">
          {asset.name}
        </div>
      </div>
      <AssetPrice asset={asset} />
    </Link>
  );
}
