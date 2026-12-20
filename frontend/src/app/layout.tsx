import { Link, Outlet, ScrollRestoration } from 'react-router';

import { ConnectionIndicator } from '@/features/live-prices';
import { ThemeToggle } from '@/features/theme';

// The header's content and the page share one centred column, so they line
// up. The side padding narrows on a phone.
const column = 'mx-auto w-full max-w-5xl px-4 sm:px-6';

export function Layout() {
  return (
    <>
      <header className="border-b">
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
            Mini Trading App
          </Link>
          <div className="flex items-center gap-2">
            <ConnectionIndicator />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className={`${column} py-6`}>
        <Outlet />
      </main>
      {/* A new page starts at the top; Back returns to where the user left. */}
      <ScrollRestoration />
    </>
  );
}
