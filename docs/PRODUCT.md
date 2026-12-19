# Mini Trading App — Product

A small web app for following stocks: a list with live prices, a stock detail
page with a price chart, and a watchlist.

## In scope

### Stock list

- Each stock shows its name and current price.
- Prices update live over a socket connection.

### Stock detail

- Opening a stock shows its live price.
- A chart of its historical performance across periods (1D, 1W, 1Y, and so on).

### Watchlist

- The user can star their favourite stocks; this is reflected in the app.
- Stored in the browser's localStorage.

## Data

- Our own backend simulates the market: the stock list, price history and live
  price updates over a socket.
- The market is the 100 stocks of the S&P 100, all priced in USD.
- The simulated data behaves like a real service, live updates included.

## Out of scope

- Accounts and authentication.
- Trading: orders, portfolio, balances.
- Real market data.

## Constraints

- Code a team will keep building on: quality and scalability matter.
- Every stock's price updates at least 5 times a second; the UI stays smooth
  under the full stream.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Repository | pnpm workspace: `frontend`, `backend`, `shared` | The contract between the frontend and the backend is described once. |
| Language | TypeScript, strict mode | One language and shared types across all packages. |
| Frontend | React + Vite | A single-page app; server rendering is not needed. |
| Routing | React Router | Two screens: the stock list and the stock detail. |
| Request data | TanStack Query | The stock list and the price history per period, with caching. |
| Live prices, watchlist | Zustand | Only the row whose price changed re-renders; `persist` keeps the watchlist in localStorage. |
| Chart | Lightweight Charts | Built for financial charts; updates the latest point live. |
| UI | Tailwind CSS + shadcn/ui | Accessible components copied into the repo, with our own theme; a base the team can extend. |
| Backend | Node.js + Fastify | Serves the stock list and the price history over HTTP. |
| Backend build | tsx in development, tsdown for production | Production runs JavaScript, not TypeScript; tsdown bundles `shared` into the backend. |
| Socket | Socket.IO | Reconnection, per-stock subscriptions and typed events out of the box. |
| Validation | Zod, in `shared` | API responses and socket messages are checked at the boundary. |
| Quality | ESLint, Prettier, Vitest | Linting, formatting and tests. |

