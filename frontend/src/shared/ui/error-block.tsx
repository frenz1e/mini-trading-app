import { Button } from './button';

// A failed load or refresh: the screen's own message, and "Try again",
// which calls `onRetry`.
export function ErrorBlock({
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
