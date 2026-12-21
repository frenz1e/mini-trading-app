import { Link, Outlet, ScrollRestoration } from 'react-router';

import { ConnectionIndicator } from '@/entities/live-price';
import { ThemeToggle } from '@/features/toggle-theme';
import { Watchlist } from '@/features/watchlist';

// The header's content and the page share one centred column, so they line
// up. The side padding narrows on a phone.
const column = 'mx-auto w-full max-w-5xl px-4 sm:px-6';

export function Layout() {
  return (
    <>
      {/*
        Stays at the top of the window while the page scrolls. Opaque, and
        above the page, whose list rows are positioned. Its height, the h-14
        of its first row and the border, with the h-8 of the watchlist's
        strip while the strip shows, is the window's scroll padding in
        index.css: keep in step.
      */}
      <header className="sticky top-0 z-10 border-b bg-background">
        <div
          className={`${column} flex h-14 items-center justify-between gap-4`}
        >
          <Link to="/" className="flex items-center gap-2 font-semibold">
            {/* The app's mark, as in public/favicon.svg: keep in step. */}
            <svg viewBox="0 0 32 32" aria-hidden="true" className="size-6">
              <rect width="32" height="32" rx="8" className="fill-primary" />
              <path
                d="M7 21l6-6 4 4 8-8M19 11h6v6"
                fill="none"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-primary-foreground"
              />
            </svg>
            {/*
              Below sm the mark stands alone, so "Reconnecting…" fits next
              to it on one line. The link keeps its name for assistive
              technology at every width.
            */}
            <span className="sr-only sm:not-sr-only">Mini Trading App</span>
          </Link>
          <div className="flex items-center gap-2">
            <ConnectionIndicator />
            <ThemeToggle />
          </div>
        </div>
        {/*
          The watchlist's strip, while the watchlist holds tickers: the page
          moves down when it comes and up when it goes.
        */}
        <div className={column}>
          <Watchlist />
        </div>
      </header>
      <main className={`${column} py-6`}>
        <Outlet />
      </main>
      {/*
        A new page starts at the top; Back returns to where the user left.
        Keep it after <main>: the asset list's virtualiser scrolls the window
        when it attaches, in a layout effect, and layout effects run children
        first and siblings in order, so the restoration comes after it.
      */}
      <ScrollRestoration />
    </>
  );
}
