import { useParams } from 'react-router';
import type { Asset } from 'shared';

import { useAssets } from '@/entities/asset';
import { useCurrentPrice } from '@/entities/live-price';
import { PriceChart } from '@/features/price-chart';
import { FavoriteToggle } from '@/features/toggle-favorite';
import { NotFoundPage } from '@/pages/not-found-page';
import { formatPrice } from '@/shared/lib/format-price';
import { Button } from '@/shared/ui/button';

// The bars that stand for the name and the price while the asset loads,
// hidden from assistive technology, which the status tells. Each is as tall
// as the line it stands for, with its margins, so the page does not jump
// when the asset comes.
const placeholder = 'rounded-sm bg-muted motion-safe:animate-pulse';

export function AssetDetailPage() {
  // The ticker as the address has it: React Router decodes the segment, so
  // BRK.B arrives as BRK.B. Always set on `assets/:symbol`, the route that
  // renders this page.
  const { symbol } = useParams<'symbol'>();
  // The list's own query: from the list the answer is already in the cache,
  // and the asset shows at once. docs/stages/08.1-asset-page.md, "The asset
  // comes from the list's answer".
  const { data: assets, isError, refetch } = useAssets();
  // Matched exactly, as the contract matches tickers: aapl is not AAPL.
  const asset = assets?.find((candidate) => candidate.symbol === symbol);
  // Data wins over an error: a refetch that fails keeps the asset. A fetch
  // without data puts the query back to pending, so "Try again" shows the
  // placeholders again.
  const failed = assets === undefined && isError;
  const loading = assets === undefined && !isError;

  // The answer holds every asset of the market, so a ticker it does not hold
  // has no asset. The address stays.
  if (assets !== undefined && asset === undefined) {
    return <NotFoundPage />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        {/*
          The star comes once the asset is known, after the ticker, so the
          ticker stays where it is. It is 32 px tall, the heading's line, so
          nothing below moves either.
        */}
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{symbol}</h1>
          {asset !== undefined && <FavoriteToggle symbol={asset.symbol} />}
        </div>
        {asset !== undefined && (
          <p className="text-muted-foreground">{asset.name}</p>
        )}
        {loading && (
          <div aria-hidden="true" className={`my-1 h-4 w-48 ${placeholder}`} />
        )}
      </div>
      {/*
        Mounts with the page already saying "Loading the asset…", so the
        first load is usually not announced. It stays in place between
        states, so the loading that "Try again" starts is.
      */}
      <p role="status" className="sr-only">
        {loading && 'Loading the asset…'}
      </p>
      {asset !== undefined && <Price asset={asset} />}
      {loading && (
        <div aria-hidden="true" className={`my-1 h-8 w-40 ${placeholder}`} />
      )}
      {failed && (
        // One text for every error: no answer, any code, a body that fails
        // its schema.
        <div className="flex flex-col items-start gap-4">
          <p role="alert">Couldn't load the asset.</p>
          <Button
            variant="outline"
            onClick={() => {
              void refetch();
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {/* Keyed by the ticker: another asset opens on 1D. */}
      {asset !== undefined && <PriceChart key={asset.symbol} asset={asset} />}
    </div>
  );
}

// The asset's current price, in the text colour: a large price turning red
// and green several times a second is loud. docs/stages/08.1-asset-page.md,
// "The price in the text colour". A component of its own, so that it holds
// the ticker while mounted and a tick re-renders the price alone, not the
// page. On one line: the formatted price does not wrap.
function Price({ asset }: { asset: Asset }) {
  const { price } = useCurrentPrice(asset);

  return (
    <p className="text-4xl font-semibold whitespace-nowrap tabular-nums">
      {formatPrice(price, asset.currency)}
    </p>
  );
}
