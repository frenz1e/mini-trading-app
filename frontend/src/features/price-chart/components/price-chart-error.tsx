import { Button } from '@/shared/ui/button';

// A failed load or refresh of the history, with "Try again". Its message is
// the same for every error: no answer, any code, a body that fails its
// schema.
export function PriceChartError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-4">
      <p role="alert">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
