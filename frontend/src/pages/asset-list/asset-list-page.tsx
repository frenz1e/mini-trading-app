import { AssetList } from '@/features/asset-list';

export function AssetListPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Assets</h1>
      <AssetList />
    </div>
  );
}
