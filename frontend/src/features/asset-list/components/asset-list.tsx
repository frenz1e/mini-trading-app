import { useAssets } from '@/entities/asset';
import { ErrorBlock } from '@/shared/ui/error-block';

import { AssetListPlaceholder } from './asset-list-placeholder';
import { AssetListRows } from './asset-list-rows';

// Every asset of the market with its live price: loads the list and shows
// its rows, or what stands for them while it loads, fails or is empty. One
// block is in the flow at a time, so a screen places the list as one element.
export function AssetList() {
  const { data: assets, isError, refetch } = useAssets();
  // Data wins over an error: a refetch that fails keeps the list. A fetch
  // without data puts the query back to pending, so "Try again" shows the
  // placeholders again.
  const failed = assets === undefined && isError;
  const loading = assets === undefined && !isError;

  return (
    <>
      {/*
        Mounts with the list already saying "Loading assets…", so the first
        load is usually not announced. It stays in place between states, so
        the loading that "Try again" starts is.
      */}
      <p role="status" className="sr-only">
        {loading && 'Loading assets…'}
      </p>
      {assets !== undefined && assets.length > 0 && (
        <AssetListRows assets={assets} />
      )}
      {assets?.length === 0 && (
        <p className="text-muted-foreground">No assets.</p>
      )}
      {failed && (
        // One text for every error: no answer, any code, a body that fails
        // its schema.
        <ErrorBlock
          message="Couldn't load the assets."
          onRetry={() => {
            void refetch();
          }}
        />
      )}
      {loading && <AssetListPlaceholder />}
    </>
  );
}
