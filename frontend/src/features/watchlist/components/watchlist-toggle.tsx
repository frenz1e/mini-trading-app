import { StarIcon } from 'lucide-react';

import { Button } from '@/shared/ui/button';

import { useWatchlistStore } from '../store';

// The star: a toggle button, pressed for a ticker in the watchlist, that
// adds the ticker to the watchlist or removes it. Its name stays the same
// either way, as a toggle button's does; the pressed state tells which.
export function WatchlistToggle({ symbol }: { symbol: string }) {
  // Re-renders only when this ticker joins or leaves the watchlist, not on
  // every change of the watchlist.
  const inWatchlist = useWatchlistStore((state) =>
    state.symbols.includes(symbol),
  );
  const toggle = useWatchlistStore((state) => state.toggle);

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Favorite ${symbol}`}
      aria-pressed={inWatchlist}
      onClick={() => {
        toggle(symbol);
      }}
    >
      <StarIcon
        className={
          inWatchlist ? 'fill-current text-primary' : 'text-muted-foreground'
        }
      />
    </Button>
  );
}
