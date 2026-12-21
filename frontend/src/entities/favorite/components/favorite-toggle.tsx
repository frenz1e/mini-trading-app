import { StarIcon } from 'lucide-react';

import { Button } from '@/shared/ui/button';

import { useIsFavorite } from '../hooks/use-is-favorite';
import { toggleFavorite } from '../store';

// The star: a toggle button, pressed for a starred ticker, that stars the
// ticker or removes its star. Its name stays the same either way, as a
// toggle button's does; the pressed state tells which.
export function FavoriteToggle({ symbol }: { symbol: string }) {
  const isFavorite = useIsFavorite(symbol);

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Favorite ${symbol}`}
      aria-pressed={isFavorite}
      onClick={() => {
        toggleFavorite(symbol);
      }}
    >
      <StarIcon
        className={
          isFavorite ? 'fill-current text-primary' : 'text-muted-foreground'
        }
      />
    </Button>
  );
}
