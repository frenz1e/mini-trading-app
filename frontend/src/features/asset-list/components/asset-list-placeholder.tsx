import { PlaceholderBar } from '@/shared/ui/placeholder-bar';

import { ROW_HEIGHT } from '../constants';

// Rows of the list's height, laid out as a row is, so the page does not jump
// when the list comes: a square of the star's size where the star's button
// is, then the ticker, the name and the price. Hidden from assistive
// technology, which the status tells.
export function AssetListPlaceholder() {
  return (
    <div aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className="flex items-center border-b pl-1.5"
          style={{ height: ROW_HEIGHT }}
        >
          <div className="flex size-8 shrink-0 items-center justify-center">
            <PlaceholderBar className="size-4" />
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-4 pr-3 pl-1.5">
            <div className="flex flex-col gap-2">
              <PlaceholderBar className="h-4 w-14" />
              <PlaceholderBar className="h-3 w-40" />
            </div>
            <PlaceholderBar className="h-4 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}
