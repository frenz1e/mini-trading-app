import { useWatchlistAssets } from '../hooks/use-watchlist-assets';
import { useWatchlistStore } from '../store';
import { WatchlistList } from './watchlist-list';

// The watchlist's assets with their live prices, a row of the header on
// every screen while the watchlist holds tickers. Whether it shows depends
// on the saved tickers alone, which are there on the first render, so the
// header has its height at the first paint and keeps it when the answer
// comes. Without items while the list's answer loads, after it fails, or
// when it holds none of the tickers. docs/stages/09-watchlist.md.
export function Watchlist() {
  const shown = useWatchlistStore((state) => state.symbols.length > 0);
  const assets = useWatchlistAssets();

  if (!shown) {
    return null;
  }

  return (
    <nav
      aria-label="Watchlist"
      // The strip's one height, whatever it shows, and its mark: both are in
      // the window's scroll padding in index.css, keep in step.
      data-watchlist
      className="h-10"
    >
      {assets.length > 0 && <WatchlistList assets={assets} />}
    </nav>
  );
}
