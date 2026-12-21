import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef } from 'react';
import type { Asset } from 'shared';

import { WatchlistItem } from './watchlist-item';

// Every item's width in px: the virtualiser counts in px, and one width
// leaves nothing to measure. Room for a five-letter ticker next to a price
// such as $1,106.00; a longer ticker is cut.
const ITEM_WIDTH = 160;

// The items rendered, and so holding their tickers, on either side of the
// view: 3 items, 480 px, about as far ahead as the asset list's 8 rows.
const OVERSCAN = 3;

// The watchlist's items, virtualised on the strip's own sideways scroll:
// only the items in view and the overscan are rendered. Nothing scrolls it
// but the user. docs/stages/09-watchlist.md, "Scrolled by hand" and
// "Virtualised, like the list".
export function WatchlistList({ assets }: { assets: Asset[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    horizontal: true,
    count: assets.length,
    getScrollElement: () => scrollRef.current,
    // Items of one width: an estimate that is exact, and nothing to measure.
    estimateSize: () => ITEM_WIDTH,
    overscan: OVERSCAN,
  });

  return (
    <div
      ref={scrollRef}
      // No scrollbar, in Firefox and in WebKit and Blink: the strip still
      // scrolls by trackpad, touch, Shift and the wheel, and to an item
      // reached by Tab. The sideways scroll stops at the ends instead of
      // passing on to the page, where a trackpad's swipe would go back in
      // history.
      className="h-full [scrollbar-width:none] overflow-x-auto overflow-y-hidden overscroll-x-contain [&::-webkit-scrollbar]:hidden"
    >
      <ul
        // Without list-style, which Tailwind's preflight removes, WebKit stops
        // exposing a ul as a list, and with it the items' size and positions.
        role="list"
        className="relative h-full"
        style={{ width: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((item) => {
          const asset = assets[item.index];
          return (
            <li
              key={asset.symbol}
              // The item's place in the watchlist, from 1, and the
              // watchlist's length: only the items near the view are in the
              // page.
              aria-posinset={item.index + 1}
              aria-setsize={assets.length}
              className="absolute top-0 left-0 h-full"
              // Where the virtualiser puts the item, from the strip's start.
              style={{
                width: ITEM_WIDTH,
                transform: `translateX(${String(item.start)}px)`,
              }}
            >
              <WatchlistItem asset={asset} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
