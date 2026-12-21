# Stage 9 · Watchlist

The user stars the assets they follow, in the list and on an asset's page; a
strip under the header shows them with their live prices on every screen. The
live prices are in [Stage 6](06-live-prices.md), the list in
[Stage 7](07-asset-list.md), the asset page in
[Stage 8.1](08.1-asset-page.md).

## Scope

- Every row of the list starts with a star; the asset page has one next to
  its ticker once the asset is known. A click adds the asset to the
  favourites or removes it, and every star and the strip show it at once. A
  click on a row's star does not open the asset.
- The star is a toggle button named with the ticker, "Favorite AAPL",
  pressed for a favourite: filled in `primary` when pressed, an outline in
  `muted-foreground` when not.
- The strip is a second row of the sticky header, on every screen, while
  the watchlist has tickers; with none, there is no strip and the header is
  its top row alone. It stays at the top while the page scrolls.
- Whether it shows depends on the saved tickers, which are there on the
  first render, not on the list's answer: the header's height is final at
  the first paint and nothing moves when the answer comes.
- It shows the favourites in the order they were added, the newest last.
  Each chip is the ticker and the live price, coloured by the direction of
  its last change as in the list, and links to the asset's page. Chips have
  one fixed width; a long ticker is cut.
- It scrolls sideways by hand, with no scrollbar shown, and never moves by
  itself. Only the chips in view and a few each way are rendered and hold
  their tickers.
- While the list's answer loads, or when it fails, the strip is shown with
  no chips: the list and an asset's page show the loading and the error, and
  their "Try again" is the same query.
- A favourite the answer does not hold is not shown and stays saved; when
  the answer holds none of them, the strip is shown with no chips.
- The list follows the header's height: when the strip appears or goes while
  the list is shown, the list measures again where it starts, so its rendered
  rows stay the ones in view.
- The favourites are saved in localStorage under `favorites` and are in
  place on the first render after a reload. A change made in another tab
  shows here at once.
- A saved value that is not a list of tickers counts as no favourites. With
  localStorage blocked, the favourites work until the page closes.

Known limits:

- With localStorage blocked, Zustand logs a warning on every change.
- The first star and the removal of the last one move the page by the
  strip's 40 px; at the top of the page the row under the cursor moves.
- With the strip, the header is 40 px taller, on a phone too, until Stage 10.
- With no scrollbar, a mouse wheel scrolls the strip only with Shift; a
  trackpad, touch and the keyboard's focus scroll it as they are.
- Every chip rendered is a Tab stop before the page's content.
- On "Page not found" and the error page, which show no loading or error of
  the list, a failed answer leaves the strip empty until the query fetches
  again, on focus or reconnect.
- A focused chip scrolled past the overscan is unmounted, and the focus goes
  to the page; Find in page finds only the rendered chips.

## Not in this stage

- The list narrowed to the favourites, tabs All / Favorites: dropped, the
  strip shows them on every screen.
- Reordering favourites, removing them from the strip, favourites shared
  across devices: not in the roadmap.
- Phones, the price while disconnected, the states made the same on every
  screen: Stage 10.

## Decisions

### A strip instead of a filter

"See that reflected in the app": the strip shows the favourites on every
screen, an asset's page included. Rejected: tabs All / Favorites over the
list, seen on the list alone; both, two places showing the same favourites.

### In the sticky header, only with tickers

An empty strip on every screen is noise, so it shows only while the
watchlist has tickers. The cost: the first star and the removal of the last
one move the page by 40 px. The window's scroll padding follows the header's
height, with the strip and without it, so focus stops below the header. The
list measures again where it starts whenever the content above it changes
height, so the strip never leaves the list's virtualiser 40 px off.

Rejected: a strip always there with a hint when empty, which never moves the
page but stands on every screen; a `position: fixed` bar, a third height to
keep in step.

### Scrolled by hand

Prices that change several times a second cannot be read in a moving tape,
and moving content needs a pause control (WCAG 2.2.2). No scrollbar is
shown: under a 40 px row of chips it is noise. Rejected: an auto-scrolling
ticker tape; turning the mouse wheel into sideways scroll, a behaviour of
our own over the browser's.

### Virtualised, like the list

The favourites may be the whole market: unvirtualised, 100 favourites are
100 tickers held and 100 chips re-rendered per frame on every screen.
`@tanstack/react-virtual`, horizontal, on the strip's own scroll; chips of
one width in px, so nothing is measured.

### Zustand `persist`, with a check of the saved value

The store PRODUCT.md names. It loads from localStorage synchronously, so the
stars are right on the first render, and keeps the state in memory by
itself when localStorage is blocked. Its `merge` takes the saved list only
when it is a list of strings, duplicates dropped; anything else, or nothing,
gives no favourites, as the theme ignores a value it does not know: a string
would match tickers by substring, a number would break the render.

Rejected: a wrapper of our own around localStorage. A write that fails, a
full storage or a `localStorage` that is `null` as in Firefox with storage
switched off, throws from the click while the star still works in memory;
both are out of reach in practice.

### Tabs in sync

Each tab writes its whole list, so two tabs would overwrite each other's
stars. On the `storage` event for `favorites` from another tab, or for a
clear of the whole storage, which has no key, the store loads again from
localStorage. Rejected: no sync, a star lost after a click in another tab.

### Where the code lives

Two slices. `entities/favorite` owns the starred tickers: their order,
starring, the saved value and the tabs in sync; its store stays inside,
behind the star, `FavoriteToggle`, a hook and `toggleFavorite`. The star is
the entity's UI: the asset list's feature shows it in a row and the asset's
page places it. `features/watchlist` is the strip, placed by the layout
under the header: one hook joins the answer's assets with the starred
tickers, in their order, skipping the ones the answer does not hold.

Features do not import each other, so the state and the star, which the
list's feature and the strip's need, lie below them.

Rejected: one slice `features/watchlist` with the state, the star and the
strip, two capabilities and domain state in a feature; the star as a
feature of its own, `toggle-favorite`, which the list's feature could not
import; the strip in `app/`, product logic in the frame of the app; a
`widgets/` layer, a new layer for one component.

The coloured price moves from the list page to the live-price entity: the
list and the strip show it the same way. A row's link and its star are
siblings: a button inside a link is invalid HTML, and its click would open
the asset.

## How to verify

Tests:

1. A row's star adds and removes the favourite and is pressed accordingly;
   its click does not open the asset.
2. The asset page's star does the same, and the row and the strip follow;
   no star while the asset loads or for an unknown ticker.
3. The strip shows the favourites in the order added, each with its ticker
   and its price, linked to its page.
4. A tick re-renders its chip's price alone; in the list, still the price
   cell alone. The chip's colour follows the direction as the list's does.
5. With 1,000 favourites only the chips in view and the overscan are
   rendered and hold their tickers.
6. No tickers saved: no strip. Tickers saved that the answer does not hold:
   the strip with no chips, and the tickers stay saved. With tickers saved,
   while the answer loads or after it fails: the strip with no chips.
7. A store loaded afresh from localStorage has the saved favourites, in
   order.
8. A saved value that is not a list of strings gives no favourites and no
   error; duplicates are dropped.
9. A `storage` event for `favorites` from another tab shows its favourites
   here.
10. With localStorage blocked, reading it throwing, the stars still work,
    with no error.
11. When the content above the list changes height after it mounts, the
    list's rendered rows follow its new place.

Live:

- Stars in the list and on the page, in both themes; the strip appears with
  the first star and goes with the last; a chip opens its page.
- After the strip appears or goes, the list's rows near the window still
  render and their prices change as the page scrolls.
- The strip stays at the top while the list scrolls; Tab and Shift+Tab
  through the rows stop below the header, with the strip and without it.
- A reload keeps the favourites, with the header at its height from the
  first paint; two tabs follow each other.
- With many favourites the strip scrolls sideways with no scrollbar shown,
  and its prices change.

`pnpm check` passes.
