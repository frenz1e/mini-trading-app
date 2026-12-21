import { PlaceholderBar } from '@/shared/ui/placeholder-bar';

// Stands for the change while the history loads: as tall as its line, with
// its margins.
export function PriceChangePlaceholder() {
  return <PlaceholderBar className="my-1 h-4 w-36" />;
}
