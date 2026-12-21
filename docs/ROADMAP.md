# Mini Trading App — Roadmap

What the app must do is described in [PRODUCT.md](PRODUCT.md); how it is built,
in [ARCHITECTURE.md](ARCHITECTURE.md).

| # | Stage | Time |
|---|---|---|
| 1 | Foundation |
| 2 | Contract |
| 3 | Visual base |
| 4 | Price simulation |
| 5 | Market API |
| 6 | Live prices |
| 7 | Asset list |
| 8 | Asset detail |
| 8.1 | Asset page |
| 8.2 | Price chart |
| 9 | Watchlist |
| 10 | Polish |
| 11 | Delivery |

## 1 · Foundation

The environment the later stages build on.

Details: [stages/01-foundation.md](stages/01-foundation.md)

Done when:

- The AI setup and the docs are committed first, before any code.
- The project is set up: the frontend, the backend and the `shared` package.
- One command starts the whole app; one command runs all checks.
- Smoke check: the frontend shows an empty page, the backend answers a health
  route.
- `shared` holds one example schema, the health route's response, and both the
  backend and the frontend import it.

## 2 · Contract

The contract between the frontend and the backend.

Details: [stages/02-contract.md](stages/02-contract.md)

Depends on: Foundation.

Not in this ticket: the code that serves or uses the contract (Market API and
the frontend stages).

Done when:

- Its shape is written as schemas in `shared`: the list of assets with their
  current prices, the price history for a period, the live price updates.
- Its rules, which the schemas alone don't show, are written in
  `docs/ARCHITECTURE.md`.

## 3 · Visual base

The look of the app and the frame every screen is placed in.

Details: [stages/03-visual-base.md](stages/03-visual-base.md)

Depends on: Foundation.

Not in this ticket: the content and the data of the screens; components — each
screen adds the ones it needs.

Done when:

- The app has its own look: colours, type and spacing.
- The layout every screen is placed in.
- The asset list and the asset detail have their addresses, as empty pages.

## 4 · Price simulation

The core of the simulated market: how prices move.

Details: [stages/04-price-simulation.md](stages/04-price-simulation.md)

Depends on: Contract.

Not in this ticket: serving the data over HTTP or the socket (Market API);
anything in the frontend.

Done when:

- Every asset has a current price that keeps moving.
- Every asset has a price history for every period.
- History and live prices agree: the last point of the history is the current
  price.

## 5 · Market API

A backend that behaves like a real market data service.

Details: [stages/05-market-api.md](stages/05-market-api.md)

Depends on: Price simulation.

Not in this ticket: anything in the frontend.

Done when:

- It returns the list of assets with their current prices.
- It returns one asset by its ticker.
- It returns the price history of an asset for every period.
- It sends live price updates over a socket.
- Responses and socket messages follow the schemas from Contract.

## 6 · Live prices

Live prices come to the frontend here; the asset list and the asset detail
build on them.

Details: [stages/06-live-prices.md](stages/06-live-prices.md)

Depends on: Market API, Visual base.

Not in this ticket: the screens (Asset list, Asset detail).

Done when:

- The frontend receives live prices over the socket.
- It keeps up with the full stream: every asset at once, each updating
  several times a second.
- A lost connection is visible to the user, and the app recovers on its own when
  the connection returns.

## 7 · Asset list

The first screen of the app.

Details: [stages/07-asset-list.md](stages/07-asset-list.md)

Depends on: Live prices.

Not in this ticket: the star and the watchlist view (Watchlist), the chart
(Asset detail).

Done when:

- The list shows the name and the current price of each asset.
- Prices update live, and the list stays smooth with up to 1,000 assets: only
  the rows on screen receive live prices.
- Opening an asset goes to its detail page.
- Loading and error states are shown.

## 8 · Asset detail

The second screen: one asset, with its live price and a chart of its history.
It is done in two tickets, 8.1 and 8.2.

### 8.1 · Asset page

The page of an asset, with its live price.

Details: [stages/08.1-asset-page.md](stages/08.1-asset-page.md)

Depends on: Asset list. The page reads the asset from the list's answer.

Not in this ticket: the chart and the change over a period (Price chart), the
star (Watchlist).

Done when:

- The detail page of an asset shows its name and its live price.
- Loading and error states are shown.
- The address of an asset that does not exist shows a "not found" page.

### 8.2 · Price chart

The history of the asset's price, on its page.

Details: [stages/08.2-price-chart.md](stages/08.2-price-chart.md)

Depends on: Asset page.

Not in this ticket: the star (Watchlist).

Done when:

- A chart shows the history for the selected period: 1D, 1W, 1M, 3M, 1Y.
- The price change over the selected period is shown.
- The chart follows the live price and stays smooth under the stream.
- Loading and error states of the chart are shown.

## 9 · Watchlist

Details: [stages/09-watchlist.md](stages/09-watchlist.md)

Depends on: Asset list, Asset page.

Done when:

- An asset can be starred and unstarred, both in the list and on its detail page.
- A strip under the header shows the starred assets with their live prices on
  every screen, each leading to its page; it is hidden while the watchlist is
  empty.
- The watchlist survives a page reload.

## 10 · Polish

A pass over the finished screens.

Details: [stages/10-polish.md](stages/10-polish.md)

Depends on: Price chart, Watchlist.

Not in this ticket: new features; the look itself (Visual base).

Done when:

- The app works on a phone and on a desktop.
- Loading, empty and error states look and behave the same on every screen.

## 11 · Delivery

Done when:

- The README explains how to run the app, the decisions and trade-offs, what
  comes next.
- The checks run automatically on every push.
- A clean clone installs, starts and passes all checks.

## Working order

A stage starts once the stages under its "Depends on" are merged into `main`.
The steps below follow that.

1. Commit the AI setup and the docs, before any code.
2. Stage 1 · Foundation, done directly, in this order:
   1. The monorepo with its packages and tools.
   2. Smoke check: the frontend shows an empty page, the backend answers a
      health route, both use the example schema from `shared`.
3. In parallel, one each:
   - Stage 2 · Contract.
   - Stage 3 · Visual base.
4. Stage 4 · Price simulation.
5. Stage 5 · Market API.
6. Stage 6 · Live prices.
7. Stage 7 · Asset list.
8. Stage 8.1 · Asset page.
9. In parallel, one each:
   - Stage 8.2 · Price chart.
   - Stage 9 · Watchlist.
10. Stage 10 · Polish.
11. Stage 11 · Delivery.

Steps 4–8 each build on the previous one; the asset page reads the asset
from the list's answer. Price chart and Watchlist can run in parallel:
Watchlist adds a star to the list and to the asset page, and needs no chart.
Polish touches every screen.

This roadmap stays short. A stage done as a `/ticket` gets its detailed
description in `docs/stages/`, linked from the stage's section.
