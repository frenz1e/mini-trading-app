import { assetListResponseSchema } from 'shared';

import { requestApi } from '@/shared/api/http-client';

export function fetchAssets({ signal }: { signal: AbortSignal }) {
  return requestApi('/api/assets', assetListResponseSchema, signal);
}
