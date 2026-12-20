# Stage 7 · Asset list

The first screen: every asset with its live price, each row leading to the
asset's detail. Built for up to 1,000 assets: the list is virtualised, and
only the rendered rows receive live prices. The contract is in
[ARCHITECTURE.md](../ARCHITECTURE.md#the-contract), the live prices in
[Stage 6](06-live-prices.md).

## Scope

- `/` shows "Assets" and every asset of `GET /api/assets`, in the answer's
  order: the ticker and the name on the left, the price on the right.
- The price is formatted by its currency in `en-US`, `$338.12`. Its colour
  tells the direction of the last change, `up` or `down`, and none until an
  earlier different price is known. A tick with the same price keeps it.
- Rows are 56 px tall; a long name is cut with an ellipsis.
- A row links to `/assets/:symbol` with the ticker as it is: `BRK.B` opens
  the detail of `BRK.B`.
- Only the rows of the window and an overscan of 8 rows each way are
  rendered and hold their tickers. Scrolling sends the difference, at most
  one `subscribe` and one `unsubscribe` per task.
- The header stays at the top; a row focused from the keyboard stops below
  it.
- Loading: placeholder rows and a "Loading assets…" status. An error with
  nothing to show: "Couldn't load the assets." and "Try again". A failed
  refetch keeps the list. An empty answer: "No assets."
- Back from a detail shows the list from the cache, where the user left it.

Known limits:

- A focused row scrolled past the overscan is unmounted, and the focus goes
  to the page.
- The list's distance from the top of the page is measured once, as it
  mounts.
- With a browser's default font size well above 16 px, a row's text may not
  fit.
- Find in page finds only the rendered rows.

## Not in this stage

- The star and the watchlist: Stage 9. The detail and its chart: Stage 8.
- Prices while disconnected, and the states made the same on every screen:
  Stage 10.
- Search, sorting and pagination: not in the roadmap.
- A live check on 1,000 assets: the backend serves the S&P 100; the tests
  check 1,000.

## Decisions

### Virtualised, for 1,000 assets

At 1,000 assets every row rendered means 1,000 rows and about 7,000 ticks a
second; virtualised, about 30 rows and 210 ticks. The contract stays: the
answer is about 100 KB.

Rejected: every row rendered, with or without an `IntersectionObserver`
deciding what to hold: React's work grows with the list.

### `@tanstack/react-virtual`, on the window

It renders no markup of its own and follows the page's scroll, so the
header and the scroll restoration work as before.

Rejected: `react-window`, which scrolls its own element that the scroll
restoration does not restore; `react-virtuoso`, heavier, measuring rows.

### The price cell holds the ticker

The cell is the smallest part that changes on a tick: a tick re-renders it
alone, and the cells rendered are exactly the tickers held.

Rejected: the screen or the row reading the price: every row, or its ticker
and name, would re-render on every tick.

### An overscan of 8 rows

448 px ahead of the window: at a normal scroll a row's latest tick arrives
before the row is seen. The cost: on a fast fling a row may show an older
price for a moment, until its tick arrives.

Rejected: the default of 1, which shows old prices while scrolling; 15 rows,
fresher on a fling but half as many rows again held and rendered; fixed
blocks of tickers, which hold three to five times as many.

### Subscriptions change once per task, as they are

How fresh a row is depends on how early it is held, not on how the messages
are split.

Rejected: the visible rows first, a delayed release, a pause while
scrolling, ticks batched over the socket.

### Rows of a fixed 56 px

Nothing is measured or converted; page zoom scales pixels too.

Rejected: rem converted from the font size while rendering; rows measured
by a `ResizeObserver` each.

### The header stays at the top

Sticky in the page's flow, so the window still scrolls. The scroll padding
is the header's height, so a focused row is never hidden under it (WCAG 2.2,
"Focus Not Obscured").

Rejected: a header that scrolls away; a fixed one, a third place to keep in
step; a blurred one, drawn again on every frame.

### The direction is told by colour alone

An arrow or a sign would flicker with the jitter. The cost: a person who
does not tell red from green does not see the direction. This replaces the
rule of Stage 3.

### The store keeps the previous price

The direction is a fact about the price, not about a cell. The store keeps,
with each latest tick, the earlier different price and its time;
`useCurrentPrice` returns it next to the current price, by ARCHITECTURE.md,
"The current price". The cell keeps no state, and a row that mounts again
shows its colour at once.

Rejected: the previous price in the cell's state, an effect or a ref.

### Rows are not memoised

The window keeps the rendered rows to about 30, so their render is cheap.

### Requests and prices are formatted in `lib/`

Both are rules of the whole app, and Stage 8 needs them. The request reads
an answer by its schema, taken by `parse`, and its error carries the code of
the error body. The formatter keeps one `Intl.NumberFormat` per currency.

### TanStack Query's defaults, and the list kept in the cache

The retries and the refetch on focus stay; the cost is about 7 s of
placeholders before the error. The list stays in the cache for the page's
lifetime, so Back finds it however long the detail was open.

### New packages

`@tanstack/react-virtual` 3.15.4.

## How to verify

Tests:

1. The request: a valid 2xx gives the data; anything else gives an error,
   with the code only for an error body.
2. The formatter: `338.12` USD is `$338.12`, `1106` is `$1,106.00`.
3. The rows show each asset in order and link to its detail; `BRK.B` too.
4. A tick re-renders its price cell alone.
5. The colour: none, `up`, `down`, kept by the same price, compared with the
   answer's price for the first tick, shown at once after a remount; no
   commit shows a new price in the old colour.
6. At 1,000 assets only the window and the overscan are rendered and held.
7. Loading shows the placeholders and the status.
8. An error shows the message; "Try again" loads again.
9. A failed refetch keeps the list.
10. An empty answer shows "No assets."
11. `/` shows the list inside the layout.
12. Back after more than 5 minutes shows the list from the cache.

Live:

- Prices change and are coloured, in both themes; scrolling sends the
  differences and stays smooth.
- A row opens its detail; Back returns to the same place.
- With the backend stopped: placeholders, then the error.
- Tab and Shift+Tab move through the rows below the header.

`pnpm check` passes.
