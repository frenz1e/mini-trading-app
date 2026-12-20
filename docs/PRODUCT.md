# Mini Trading App — Product

A small web app for following assets: a list with live prices, an asset detail
page with a price chart, and a watchlist.

## In scope

### Asset list

- Each asset shows its name and current price.
- Prices update live over a socket connection.

### Asset detail

- Opening an asset shows its live price.
- A chart of its historical performance across periods (1D, 1W, 1Y, and so on).

### Watchlist

- The user can star their favourite assets; this is reflected in the app.
- Stored in the browser's localStorage.

## Data

- Our own backend simulates the market: the asset list, price history and live
  price updates over a socket.
- The market is the S&P 100: 100 assets, all priced in USD.
- The simulated data behaves like a real service, live updates included.

## Out of scope

- Accounts and authentication.
- Trading: orders, portfolio, balances.
- Real market data.

## Constraints

- Code a team will keep building on: quality and scalability matter.
- Every asset's price updates at least 5 times a second; the UI stays smooth
  under the full stream.
- Prices on screen update at most about three times a second; every update
  from the server is still received and processed.
- The asset list is built for up to 1,000 assets: it stays smooth, and only
  the rows on screen receive live prices.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Repository | pnpm workspace: `frontend`, `backend`, `shared` | The contract between the frontend and the backend is described once. |
| Language | TypeScript, strict mode | One language and shared types across all packages. |
| Frontend | React + Vite | A single-page app; server rendering is not needed. |
| Routing | React Router | Two screens: the asset list and the asset detail. |
| Request data | TanStack Query | The asset list and the price history per period, with caching. |
| Long lists | TanStack Virtual | Only the rows on screen are rendered and receive live prices; follows the page's scroll. |
| Live prices, watchlist | Zustand | Only the price whose ticker changed re-renders; `persist` keeps the watchlist in localStorage. |
| Chart | Lightweight Charts | Built for financial charts; updates the latest point live. |
| UI | Tailwind CSS + shadcn/ui | Accessible components copied into the repo, with our own theme; a base the team can extend. |
| Backend | Node.js + Fastify | Serves the asset list and the price history over HTTP. |
| Backend build | tsx in development, tsdown for production | Production runs JavaScript, not TypeScript; tsdown bundles `shared` into the backend. |
| Socket | Socket.IO | Reconnection, per-asset subscriptions and typed events out of the box. |
| Validation | Zod, in `shared` | API responses and socket messages are checked at the boundary. |
| Quality | ESLint, Prettier, Vitest | Linting, formatting and tests. |

