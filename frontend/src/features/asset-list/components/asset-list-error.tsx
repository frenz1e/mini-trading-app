import { Button } from '@/components/ui/button';

// One text for every error: no answer, any code, a body that fails its
// schema.
export function AssetListError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <p role="alert">Couldn't load the assets.</p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
