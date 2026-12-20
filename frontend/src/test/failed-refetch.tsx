// A reader of the asset list's query for the tests, imported by tests only.
import { useAssets } from '@/hooks/use-assets';

// Reads the same query as the asset list and an asset's page, and tells when
// it has failed: a page re-renders in the same commit, so the test knows the
// failure has reached it.
export function FailedRefetch() {
  const { isError } = useAssets();
  return isError ? <p>The refetch failed</p> : null;
}
