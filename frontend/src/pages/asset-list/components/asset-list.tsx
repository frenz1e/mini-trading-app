import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Asset } from 'shared';

import { ROW_HEIGHT } from '../constants';
import { AssetRow } from './asset-row';

// The rows rendered, and so holding their tickers, above and below the
// window: 8 rows of 56 px, 448 px each way. At a normal scroll a row's
// latest tick arrives before the row is seen; on a fast fling a row may show
// an older price for a moment. docs/stages/07-asset-list.md, "An overscan of
// 8 rows".
const OVERSCAN = 8;

// The list, virtualised on the window: only the rows in the window and the
// overscan are rendered, and the page scrolls, not the list, so the header
// and the scroll restoration stay as they are.
export function AssetList({ assets }: { assets: Asset[] }) {
  const listRef = useRef<HTMLUListElement>(null);
  // Where the list starts in the document: the virtualiser reads the
  // window's scroll, which counts from the top of the page. Measured before
  // the first paint, and again on every change of the page's height: content
  // above the list that grows or shrinks moves the list, and the rows needed,
  // by as much, and changes the page's height with it. A measure that finds
  // the same place renders nothing.
  const [scrollMargin, setScrollMargin] = useState(0);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (list === null) {
      return;
    }
    const measure = () => {
      setScrollMargin(list.getBoundingClientRect().top + window.scrollY);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => {
      observer.disconnect();
    };
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: assets.length,
    // Rows of one height: an estimate that is exact, and nothing to measure.
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN,
    scrollMargin,
  });

  return (
    <ul
      ref={listRef}
      // Without list-style, which Tailwind's preflight removes, WebKit stops
      // exposing a ul as a list, and with it the rows' size and positions.
      role="list"
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((item) => {
        const asset = assets[item.index];
        return (
          <li
            key={asset.symbol}
            // The row's place in the whole list, from 1, and the list's
            // length. Only the rows near the window are in the page, so
            // assistive technology is told both.
            aria-posinset={item.index + 1}
            aria-setsize={assets.length}
            className="absolute top-0 left-0 w-full border-b"
            // Where the virtualiser puts the row, from the top of the list.
            style={{
              height: ROW_HEIGHT,
              transform: `translateY(${String(item.start - scrollMargin)}px)`,
            }}
          >
            <AssetRow asset={asset} />
          </li>
        );
      })}
    </ul>
  );
}
