import { useAssets } from '@/entities/asset';

import { AssetList } from './components/asset-list';
import { AssetListError } from './components/asset-list-error';
import { AssetListPlaceholder } from './components/asset-list-placeholder';

export function AssetListPage() {
  const { data: assets, isError, refetch } = useAssets();
  // Data wins over an error: a refetch that fails keeps the list. A fetch
  // without data puts the query back to pending, so "Try again" shows the
  // placeholders again.
  const failed = assets === undefined && isError;
  const loading = assets === undefined && !isError;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Assets</h1>
      {/*
        Mounts with the page already saying "Loading assets…", so the first
        load is usually not announced. It stays in place between states, so
        the loading that "Try again" starts is.
      */}
      <p role="status" className="sr-only">
        {loading && 'Loading assets…'}
      </p>
      {assets !== undefined && assets.length > 0 && (
        <AssetList assets={assets} />
      )}
      {assets?.length === 0 && (
        <p className="text-muted-foreground">No assets.</p>
      )}
      {failed && (
        <AssetListError
          onRetry={() => {
            void refetch();
          }}
        />
      )}
      {loading && <AssetListPlaceholder />}
    </div>
  );
}
